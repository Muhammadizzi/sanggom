import { MAX_PEOPLE, RuleError } from "../src/game/round";
import { CODE_LENGTH, COIN_MAX, NAME_MAX, type BotSetup, type RoomConfig, type ServerMessage } from "../src/net/protocol";
import { secureRng } from "../src/utils/random";
import { Room, type RoomAction, type RoomSnapshot } from "./room";

/**
 * Daftar room dan percakapan dengan tiap HP. Tidak tahu server mana yang dipakai:
 * attach.ts menghubungkannya ke Node, worker.ts ke Cloudflare.
 */

/** Tanpa huruf yang mudah tertukar (I, L, O). */
const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ";
const MAX_ROOMS = 500;
const MAX_MESSAGE = 2048;
/** Maksimal pesan per koneksi dalam satu jendela waktu. */
const RATE_LIMIT = 40;
const RATE_WINDOW_MS = 5000;
/** Tab di latar belakang hanya boleh mengirim ping sekali semenit, jadi batasnya harus di atas itu. */
export const SILENT_MS = 75_000;
const SWEEP_MS = 15_000;

export interface Socket {
  send(text: string): void;
  close(): void;
}

/** Tempat menyimpan room, kalau servernya bisa mati sewaktu-waktu. */
export interface RoomStore {
  save(snapshot: RoomSnapshot): void;
  remove(code: string): void;
}

export interface Connection {
  receive(text: string): void;
  closed(): void;
}

export class Hub {
  private readonly rooms = new Map<string, Room>();
  private readonly live = new Map<Socket, { lastSeen: number; closed(): void }>();
  private sweeper: ReturnType<typeof setInterval> | undefined;

  constructor(private readonly store?: RoomStore) {}

  restore(snapshots: Iterable<RoomSnapshot>): void {
    for (const saved of snapshots) {
      this.rooms.set(saved.code, Room.restore(saved, secureRng, this.hooks(saved.code)));
    }
  }

  connect(socket: Socket, lanUrl: string | null = null): Connection {
    let here: { room: Room; id: string } | null = null;
    let windowStart = 0;
    let recent = 0;
    let gone = false;

    const send = (message: ServerMessage) => {
      if (message.t === "closed") here = null;
      if (!gone) socket.send(JSON.stringify(message));
    };
    const enter = (room: Room, member: { id: string; token: string }) => {
      here = { room, id: member.id };
      send({ t: "joined", code: room.code, token: member.token, lanUrl });
      room.broadcast();
    };
    const closed = () => {
      if (gone) return;
      gone = true;
      this.live.delete(socket);
      if (this.live.size === 0 && this.sweeper !== undefined) {
        clearInterval(this.sweeper);
        this.sweeper = undefined;
      }
      here?.room.disconnect(here.id, send);
    };

    const entry = { lastSeen: Date.now(), closed };
    this.live.set(socket, entry);
    this.sweeper ??= setInterval(() => this.dropSilent(), SWEEP_MS);

    const handle = (message: Incoming) => {
      switch (message.t) {
        case "ping":
          send({ t: "pong" });
          return;
        case "create": {
          if (here) return;
          if (this.rooms.size >= MAX_ROOMS) throw new RuleError("Server sedang penuh. Coba lagi nanti.");
          const code = this.newCode();
          const room = new Room(code, message.config, secureRng, this.hooks(code));
          this.rooms.set(code, room);
          const member = room.join(message.name, send);
          if (message.bots) room.seatBots(message.bots);
          enter(room, member);
          if (message.bots) room.handle(member.id, { t: "start" });
          return;
        }
        case "join": {
          if (here) return;
          const room = this.rooms.get(message.code);
          if (!room) throw new RuleError("Room tidak ditemukan. Cek lagi kodenya.");
          enter(room, room.join(message.name, send));
          return;
        }
        case "resume": {
          if (here) return;
          const room = this.rooms.get(message.code);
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
    };

    return {
      closed,
      receive(text) {
        const now = Date.now();
        entry.lastSeen = now;
        if (now - windowStart > RATE_WINDOW_MS) {
          windowStart = now;
          recent = 0;
        }
        if (++recent > RATE_LIMIT || text.length > MAX_MESSAGE) return;
        try {
          handle(parse(text));
        } catch (error) {
          if (error instanceof RuleError) {
            send({ t: "error", message: error.message });
          } else {
            console.error(error);
            send({ t: "error", message: "Ada kesalahan di server. Coba lagi." });
          }
        }
      },
    };
  }

  /** HP yang mati atau kehilangan sinyal sering tidak sempat menutup koneksinya. */
  private dropSilent(): void {
    for (const [socket, entry] of [...this.live]) {
      if (Date.now() - entry.lastSeen < SILENT_MS) continue;
      entry.closed();
      socket.close();
    }
  }

  private hooks(code: string) {
    return {
      onChange: () => {
        const room = this.rooms.get(code);
        if (room) this.store?.save(room.snapshot());
      },
      onClose: () => {
        this.rooms.delete(code);
        this.store?.remove(code);
      },
    };
  }

  private newCode(): string {
    for (;;) {
      const code = Array.from(
        { length: CODE_LENGTH },
        () => CODE_LETTERS[Math.floor(secureRng() * CODE_LETTERS.length)],
      ).join("");
      if (!this.rooms.has(code)) return code;
    }
  }
}

type Incoming =
  | { t: "create"; name: string; config: RoomConfig; bots?: BotSetup }
  | { t: "join"; code: string; name: string }
  | { t: "resume"; code: string; token: string }
  | { t: "ping" }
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
          bandarCoins: parseCoins(c.bandarCoins, "Koin awal bandar"),
          pemainCoins: parseCoins(c.pemainCoins, "Koin awal pemain"),
        },
        bots: raw.bots === undefined ? undefined : parseBots(raw.bots),
      };
    }
    case "join":
      return { t: "join", code: parseCode(raw.code), name: parseName(raw.name) };
    case "resume":
      return { t: "resume", code: parseCode(raw.code), token: String(raw.token) };
    case "pick":
      return { t: "pick", portion: Number(raw.portion) };
    case "refill":
    case "removeBot":
      return { t: raw.t, id: String(raw.id) };
    case "addBot":
    case "start":
    case "draw":
    case "stand":
    case "reveal":
    case "resetCoins":
    case "leave":
    case "ping":
      return { t: raw.t };
    default:
      throw new RuleError("Pesan tidak dikenali.");
  }
}

function parseBots(value: unknown): BotSetup {
  const { count, role } = Object(value) as Record<string, unknown>;
  if (!Number.isInteger(count) || Number(count) < 1 || Number(count) >= MAX_PEOPLE) {
    throw new RuleError(`Jumlah bot harus 1 sampai ${MAX_PEOPLE - 1}.`);
  }
  return { count: Number(count), role: role === "bandar" ? "bandar" : "pemain" };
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
