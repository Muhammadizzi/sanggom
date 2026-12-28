import type { IncomingMessage, Server } from "node:http";
import { networkInterfaces } from "node:os";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import { WS_PATH } from "../src/net/protocol";
import { Hub } from "./hub";

/** Pasang server game ke server HTTP Node: Vite saat development, atau server/index.ts. */
export function attachGameServer(http: Pick<Server, "on">): void {
  const hub = new Hub();
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });

  http.on("upgrade", (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    if (new URL(req.url ?? "/", "http://x").pathname !== WS_PATH) return;
    wss.handleUpgrade(req, socket, head, (ws: WebSocket) => {
      const link = hub.connect(
        {
          send: (text) => ws.readyState === ws.OPEN && ws.send(text),
          close: () => ws.terminate(),
        },
        lanUrl(req),
      );
      ws.on("message", (data) => link.receive(data.toString()));
      ws.on("close", () => link.closed());
      ws.on("error", () => ws.terminate());
    });
  });
  http.on("close", () => {
    for (const ws of wss.clients) ws.terminate();
  });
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
