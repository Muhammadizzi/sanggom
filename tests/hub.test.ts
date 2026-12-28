import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Hub, SILENT_MS, type RoomStore } from "../server/hub";
import type { RoomSnapshot } from "../server/room";
import type { ClientMessage, RoomView, ServerMessage } from "../src/net/protocol";

function phone(hub: Hub) {
  const got: ServerMessage[] = [];
  const socket = { send: (t: string) => void got.push(JSON.parse(t)), close: vi.fn() };
  const link = hub.connect(socket);
  const last = <T extends ServerMessage["t"]>(t: T) =>
    got.filter((m): m is Extract<ServerMessage, { t: T }> => m.t === t).at(-1)!;
  return {
    socket,
    link,
    say: (m: ClientMessage) => link.receive(JSON.stringify(m)),
    last,
    get view(): RoomView {
      return last("state").view;
    },
  };
}

function memoryStore() {
  const saved = new Map<string, string>();
  const store: RoomStore = {
    save: (room) => void saved.set(room.code, JSON.stringify(room)),
    remove: (code) => void saved.delete(code),
  };
  const read = () => [...saved.values()].map((t) => JSON.parse(t) as RoomSnapshot);
  return { store, saved, read };
}

const config = { x1: 1000, bandarCoins: 20000, pemainCoins: 8000 };
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function startGame(hub: Hub) {
  const bandar = phone(hub);
  const budi = phone(hub);
  bandar.say({ t: "create", name: "Izzi", config });
  budi.say({ t: "join", code: bandar.view.code.toLowerCase(), name: "Budi" });
  bandar.say({ t: "start" });
  budi.say({ t: "pick", portion: 0 });
  return { bandar, budi };
}

describe("server dijalankan ulang di tengah ronde", () => {
  it("room, kartu, giliran, dan koin tetap sama setelah menyambung lagi", () => {
    const { store, read } = memoryStore();
    const { bandar, budi } = startGame(new Hub(store));
    bandar.say({ t: "stand" });
    const before = { bandar: bandar.view, budi: budi.view };

    const hub = new Hub(store);
    hub.restore(read());
    const bandar2 = phone(hub);
    const budi2 = phone(hub);
    bandar2.say({ t: "resume", code: before.bandar.code, token: bandar.last("joined").token });
    budi2.say({ t: "resume", code: before.bandar.code, token: budi.last("joined").token });

    expect(budi2.view.seats[1]!.cards).toEqual(before.budi.seats[1]!.cards);
    expect(budi2.view.seats[0]!.cards).toBeNull();
    expect(budi2.view.turnId).toBe(before.budi.turnId);
    budi2.say({ t: "stand" });
    bandar2.say({ t: "reveal" });
    vi.advanceTimersByTime(5000);
    expect(bandar2.view.phase).toBe("selesai");
    expect(bandar2.view.seats.reduce((n, s) => n + s.coins, 0)).toBe(28000);
  });

  it("batas waktu tetap jalan walaupun tidak ada yang kembali", () => {
    const { store, read } = memoryStore();
    startGame(new Hub(store));
    const hub = new Hub(store);
    hub.restore(read());
    vi.advanceTimersByTime(3 * 60_000);
    expect(read()[0]!.round!.phase).toBe("selesai");
  });

  it("room yang ditutup ikut dihapus dari penyimpanan", () => {
    const { store, saved } = memoryStore();
    const { bandar, budi } = startGame(new Hub(store));
    expect(saved.size).toBe(1);
    bandar.say({ t: "leave" });
    expect(saved.size).toBe(0);
    expect(budi.last("closed").message).toMatch(/Bandar/);
  });
});

describe("koneksi", () => {
  it("HP yang diam tanpa ping dianggap putus, yang masih ping tidak", () => {
    const { bandar, budi } = startGame(new Hub());
    for (let t = 0; t < SILENT_MS * 2; t += 20_000) {
      bandar.say({ t: "ping" });
      vi.advanceTimersByTime(20_000);
    }
    expect(bandar.last("pong")).toBeTruthy();
    expect(budi.socket.close).toHaveBeenCalled();
    expect(bandar.socket.close).not.toHaveBeenCalled();
    expect(bandar.view.seats[1]!.connected).toBe(false);
  });

  it("pesan rusak dijawab dengan pesan yang jelas, bukan membuat server mati", () => {
    const p = phone(new Hub());
    for (const text of ["", "{", "null", '{"t":"apa"}', '{"t":"create","name":"","config":{}}', '{"t":"draw"}']) {
      p.link.receive(text);
      expect(p.last("error").message.length).toBeGreaterThan(5);
    }
  });
});
