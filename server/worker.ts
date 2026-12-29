import { DurableObject } from "cloudflare:workers";
import { WS_PATH } from "../src/net/protocol";
import { Hub } from "./hub";
import type { RoomSnapshot } from "./room";

/** Server untuk Cloudflare Workers. Halamannya dari dist/, permainannya di satu Durable Object. */

interface Env {
  ASSETS: Fetcher;
  LOBBY: DurableObjectNamespace<Lobby>;
}

const PREFIX = "room:";
/** Room yang tidak berubah selama ini tidak dihidupkan lagi. */
const STALE_MS = 6 * 60 * 60_000;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === WS_PATH) return env.LOBBY.get(env.LOBBY.idFromName("utama")).fetch(request);
    return withPreview(await env.ASSETS.fetch(request), url);
  },
} satisfies ExportedHandler<Env>;

/** Isi pratinjau link untuk WhatsApp dan lainnya: alamat gambar harus lengkap, dan judulnya menyebut kode room. */
function withPreview(page: Response, url: URL): Response {
  if (!page.headers.get("Content-Type")?.includes("text/html")) return page;
  const code = url.searchParams.get("room")?.toUpperCase() ?? "";
  const set = (content: string) => ({ element: (tag: Element) => void tag.setAttribute("content", content) });

  const rewriter = new HTMLRewriter()
    .on('meta[property="og:image"]', set(`${url.origin}/og.jpg`))
    .on('meta[property="og:url"]', set(url.origin));
  if (/^[A-Z]{4}$/.test(code)) {
    rewriter
      .on('meta[property="og:title"]', set(`Kamu diajak main SANGGOM di room ${code}`))
      .on('meta[property="og:description"]', set("Tekan link ini, isi nama, dan langsung main di HP. Tanpa daftar."));
  }
  return rewriter.transform(page);
}

/**
 * Semua room ada di satu objek ini. Cloudflare bisa mematikannya kapan saja (misalnya saat deploy),
 * jadi tiap perubahan disimpan dan room dihidupkan lagi saat objeknya menyala.
 */
export class Lobby extends DurableObject<Env> {
  private readonly hub: Hub;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.hub = new Hub({
      save: (room) => void ctx.storage.put(PREFIX + room.code, { room, savedAt: Date.now() }),
      remove: (code) => void ctx.storage.delete(PREFIX + code),
    });
    void ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.list<{ room: RoomSnapshot; savedAt: number }>({ prefix: PREFIX });
      const fresh: RoomSnapshot[] = [];
      for (const [key, { room, savedAt }] of saved) {
        if (Date.now() - savedAt < STALE_MS) fresh.push(room);
        else await ctx.storage.delete(key);
      }
      this.hub.restore(fresh);
    });
  }

  override fetch(request: Request): Response {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Alamat ini khusus untuk WebSocket.", { status: 426 });
    }
    const { 0: client, 1: server } = new WebSocketPair();
    server.accept();
    const link = this.hub.connect({
      send: (text) => server.readyState === WebSocket.OPEN && server.send(text),
      close: () => server.close(1001, "Tidak ada kabar"),
    });
    server.addEventListener("message", (event) => {
      if (typeof event.data === "string") link.receive(event.data);
    });
    server.addEventListener("close", () => {
      link.closed();
      server.close();
    });
    server.addEventListener("error", () => link.closed());
    return new Response(null, { status: 101, webSocket: client });
  }
}
