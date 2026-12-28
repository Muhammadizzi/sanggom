import { randomBytes, randomInt } from "node:crypto";
import type { IncomingMessage, Server } from "node:http";
import { networkInterfaces } from "node:os";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import { RuleError } from "../src/game/round";
import {
  CODE_LENGTH,
  COIN_MAX,
  NAME_MAX,
  WS_PATH,
  type RoomConfig,
  type ServerMessage,
} from "../src/net/protocol";
import { Room, type RoomAction } from "./room";

/** Tanpa huruf yang mudah tertukar (I, L, O). */
const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ";
const MAX_ROOMS = 500;
const HEARTBEAT_MS = 20_000;
/** Maksimal pesan per koneksi tiap 5 detik. */
const RATE_LIMIT = 40;

/** Angka acak [0, 1) dari generator kriptografis, supaya kocokan tidak bisa ditebak. */
const secureRng = () => randomBytes(6).readUIntBE(0, 6) / 2 ** 48;

/** Pasang server game ke server HTTP yang sudah ada (Vite saat development, server/index.ts saat produksi). */
export function attachGameServer(http: Pick<Server, "on">): void {
  const rooms = new Map<string, Room>();
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 });

  http.on("upgrade", (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    if (new URL(req.url ?? "/", "http://x").pathname !== WS_PATH) return;
    wss.handleUpgrade(req, socket, head, (ws) => connect(ws, req));
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients as Set<WebSocket & { alive?: boolean }>) {
      if (ws.alive === false) ws.terminate();
      ws.alive = false;
      ws.ping();
    }
  }, HEARTBEAT_MS);
  http.on("close", () => {
    clearInterval(heartbeat);
    for (const ws of wss.clients) ws.terminate();
  });

  function connect(ws: WebSocket & { alive?: boolean }, req: IncomingMessage): void {
    let here: { room: Room; id: string } | null = null;
    let recent = 0;
    const cooldown = setInterval(() => (recent = 0), 5000);
    const send = (message: ServerMessage) => {
      if (message.t === "closed") here = null;
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message));
    };
    const enter = (room: Room, member: { id: string; token: string }) => {
      here = { room, id: member.id };
      send({ t: "joined", code: room.code, token: member.token, lanUrl: lanUrl(req) });
      room.broadcast();
    };

    ws.alive = true;
    ws.on("pong", () => (ws.alive = true));
    ws.on("error", () => ws.terminate());
    ws.on("close", () => {
      clearInterval(cooldown);
      here?.room.disconnect(here.id, send);
    });

    ws.on("message", (data) => {
      if (++recent > RATE_LIMIT) return;
      try {
        const message = parse(data.toString());
        switch (message.t) {
          case "create": {
            if (here) return;
            if (rooms.size >= MAX_ROOMS) throw new RuleError("Server sedang penuh. Coba lagi nanti.");
            const code = newCode(rooms);
            const room = new Room(code, message.config, secureRng, () => rooms.delete(code));
            rooms.set(code, room);
            enter(room, room.join(message.name, send));
            return;
          }
          case "join": {
            if (here) return;
            const room = rooms.get(message.code);
            if (!room) throw new RuleError("Room tidak ditemukan. Cek lagi kodenya.");
            enter(room, room.join(message.name, send));
            return;
          }
          case "resume": {
            if (here) return;
            const room = rooms.get(message.code);
            const member = room?.resume(message.token, send);
            if (room && member) enter(room, member);
            else send({ t: "closed", message: "Room itu sudah tidak ada." });
            return;
          }
          default: {
            if (!here) throw new RuleError("Kamu belum masuk room.");
            const { room, id } = here;
            if (message.t === "leave") here = null;
            room.handle(id, message);
          }
        }
      } catch (error) {
        if (error instanceof RuleError) send({ t: "error", message: error.message });
        else {
          console.error(error);
          send({ t: "error", message: "Ada kesalahan di server. Coba lagi." });
        }
      }
    });
  }
}

type Incoming =
  | { t: "create"; name: string; config: RoomConfig }
  | { t: "join"; code: string; name: string }
  | { t: "resume"; code: string; token: string }
  | RoomAction;

/** Pesan dari luar tidak pernah dipercaya: tiap field dicek ulang di sini. */
function parse(text: string): Incoming {
  let raw: Record<string, unknown>;
  try {
    raw = Object(JSON.parse(text));
  } catch {
    throw new RuleError("Pesan tidak dikenali.");
  }
  switch (raw.t) {
    case "create": {
      const c = Object(raw.config) as Record<string, unknown>;
      return {
        t: "create",
        name: parseName(raw.name),
        config: {
          x1: parseCoins(c.x1, "Nilai x1"),
          bandarCoins: parseCoins(c.bandarCoins, "Modal bandar"),
          pemainCoins: parseCoins(c.pemainCoins, "Modal pemain"),
        },
      };
    }
    case "join":
      return { t: "join", code: parseCode(raw.code), name: parseName(raw.name) };
    case "resume":
      return { t: "resume", code: parseCode(raw.code), token: String(raw.token) };
    case "pick":
      return { t: "pick", portion: Number(raw.portion) };
    case "refill":
      return { t: "refill", id: String(raw.id) };
    case "start":
    case "draw":
    case "stand":
    case "reveal":
    case "resetCoins":
    case "leave":
      return { t: raw.t };
    default:
      throw new RuleError("Pesan tidak dikenali.");
  }
}

function parseName(value: unknown): string {
  const name = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  if (name.length < 1) throw new RuleError("Isi nama kamu dulu.");
  if (name.length > NAME_MAX) throw new RuleError(`Nama maksimal ${NAME_MAX} huruf.`);
  return name;
}

function parseCode(value: unknown): string {
  const code = String(value).trim().toUpperCase();
  if (code.length !== CODE_LENGTH) throw new RuleError(`Kode room terdiri dari ${CODE_LENGTH} huruf.`);
  return code;
}

function parseCoins(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > COIN_MAX) {
    throw new RuleError(`${label} harus angka bulat lebih dari 0.`);
  }
  return value;
}

function newCode(rooms: ReadonlyMap<string, Room>): string {
  for (;;) {
    const code = Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join("");
    if (!rooms.has(code)) return code;
  }
}

/** Alamat Wi-Fi laptop ini, hanya kalau halamannya dibuka lewat localhost. */
function lanUrl(req: IncomingMessage): string | null {
  const [host, port] = (req.headers.host ?? "").split(":");
  if (host !== "localhost" && host !== "127.0.0.1") return null;
  const score = (ip: string) =>
    ip.startsWith("192.168.56.") ? 0 : ip.startsWith("192.168.") ? 3 : ip.startsWith("10.") ? 2 : 1;
  const [best] = Object.values(networkInterfaces())
    .flatMap((list) => list ?? [])
    .filter((n) => n.family === "IPv4" && !n.internal && !n.address.startsWith("169.254."))
    .map((n) => n.address)
    .sort((a, b) => score(b) - score(a));
  return best ? `http://${best}:${port ?? 80}` : null;
}
