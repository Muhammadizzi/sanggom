import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GONE_MS, OPEN_MS, PICK_MS, REVEAL_STEP_MS, Room, TURN_MS } from "../server/room";
import type { RoomView, ServerMessage } from "../src/net/protocol";
import { createSeededRng } from "../src/utils/random";

class Client {
  view!: RoomView;
  closed: string | null = null;
  id = "";
  token = "";
  /** Semua yang pernah dikirim server ke orang ini, mentah. */
  log: string[] = [];
  constructor(readonly room: Room, name: string) {
    const m = room.join(name, this.send);
    this.id = m.id;
    this.token = m.token;
    room.broadcast();
  }
  send = (m: ServerMessage) => {
    this.log.push(JSON.stringify(m));
    if (m.t === "state") this.view = m.view;
    if (m.t === "closed") this.closed = m.message;
  };
  do(t: "start" | "draw" | "stand" | "reveal" | "leave" | "resetCoins") {
    this.room.handle(this.id, { t });
  }
  pick(portion: number) {
    this.room.handle(this.id, { t: "pick", portion });
  }
  seat(who: Client) {
    return this.view.seats.find((s) => s.id === who.id)!;
  }
}

let onClose: () => void;
function setup(names = ["Budi", "Citra"], seed = 5, config = { x1: 1000, bandarCoins: 20000, pemainCoins: 8000 }) {
  onClose = vi.fn();
  const room = new Room("ABCD", config, createSeededRng(seed), onClose);
  const bandar = new Client(room, "Izzi");
  const pemain = names.map((n) => new Client(room, n));
  return { room, bandar, pemain, all: [bandar, ...pemain] };
}
function playToEnd(all: Client[]) {
  for (const c of all) if (c.view.can.stand) c.do("stand");
  all[0]!.do("reveal");
  vi.advanceTimersByTime(REVEAL_STEP_MS * all.length);
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("kerahasiaan kartu", () => {
  it("pemain saling melihat, kartu bandar tertutup, bandar tidak melihat siapa pun", () => {
    const { bandar, pemain } = setup();
    const [a, b] = pemain as [Client, Client];
    bandar.do("start");
    a.pick(0);
    b.pick(1);
    expect(a.seat(b).cards).toHaveLength(3);
    expect(b.seat(a).cards).toHaveLength(3);
    expect(a.seat(bandar)).toMatchObject({ cards: null, cardCount: 3, result: null });
    expect(bandar.seat(a).cards).toBeNull();
    expect(bandar.seat(bandar).cards).toHaveLength(3);
  });

  it("tidak ada satu pun data kartu bandar terkirim ke pemain sebelum dibuka, di banyak ronde", () => {
    for (let seed = 0; seed < 60; seed++) {
      const { bandar, pemain, all } = setup(["A", "B", "C", "D", "E"], seed);
      bandar.do("start");
      pemain.forEach((p, i) => p.pick(i));
      while (bandar.view.can.draw && bandar.seat(bandar).cardCount < 6) bandar.do("draw");
      for (const c of all) if (c.view.can.stand) c.do("stand");
      expect(bandar.view.phase).toBe("buka");
      const secret = bandar.seat(bandar).cards!;
      for (const p of pemain) {
        for (const card of secret) {
          expect(p.log.join().includes(JSON.stringify(card))).toBe(false);
        }
        expect(p.log.join()).not.toContain('"kind"');
      }
      bandar.do("reveal");
      expect(pemain[0]!.seat(bandar).cards).toEqual(secret);
    }
  });

  it("yang masuk di tengah ronde tidak melihat kartu siapa pun", () => {
    const { room, bandar, pemain } = setup();
    bandar.do("start");
    pemain.forEach((p, i) => p.pick(i));
    const late = new Client(room, "Telat");
    expect(late.view.seats.every((s) => s.cards === null)).toBe(true);
    expect(late.seat(late).inRound).toBe(false);
  });
});

describe("alur ronde", () => {
  it("bandar terbuka dulu, lalu pemain satu per satu, dan koin pindah di akhir", () => {
    const { bandar, pemain, all } = setup();
    const [a, b] = pemain as [Client, Client];
    bandar.do("start");
    a.pick(2);
    b.pick(0);
    for (const c of all) c.do("stand");
    expect(() => a.do("reveal")).toThrow(/Hanya bandar/);
    bandar.do("reveal");
    expect(a.view.seats.map((s) => s.result !== null)).toEqual([true, false, false]);
    vi.advanceTimersByTime(REVEAL_STEP_MS);
    expect(a.view.seats.map((s) => s.result !== null)).toEqual([true, true, false]);
    vi.advanceTimersByTime(REVEAL_STEP_MS);
    expect(a.view.phase).toBe("selesai");
    expect(a.view.seats.reduce((n, s) => n + s.coins, 0)).toBe(20000 + 8000 * 2);
    expect(a.view.seats.reduce((n, s) => n + s.delta!, 0)).toBe(0);
    expect(a.view.seats.every((s) => s.coins === (s.role === "bandar" ? 20000 : 8000) + s.delta!)).toBe(true);
  });

  it("semua diam: batas waktu tetap menyelesaikan ronde", () => {
    const { bandar } = setup();
    bandar.do("start");
    vi.advanceTimersByTime(PICK_MS);
    expect(bandar.view.phase).toBe("giliran");
    vi.advanceTimersByTime(TURN_MS * 3);
    expect(bandar.view.phase).toBe("buka");
    vi.advanceTimersByTime(OPEN_MS + REVEAL_STEP_MS * 2);
    expect(bandar.view.phase).toBe("selesai");
  });

  it("mengambil kartu mengulang hitungan 30 detik", () => {
    const { bandar, pemain } = setup(["Budi"], 11);
    bandar.do("start");
    pemain[0]!.pick(0);
    vi.advanceTimersByTime(TURN_MS - 1000);
    expect(bandar.view.can.draw).toBe(true);
    bandar.do("draw");
    vi.advanceTimersByTime(TURN_MS - 1000);
    expect(bandar.view.turnId).toBe(bandar.id);
    vi.advanceTimersByTime(1000);
    expect(bandar.view.turnId).toBe(pemain[0]!.id);
  });
});

describe("keluar, putus, dan modal habis", () => {
  it("maksimal 6 orang dan nama tidak boleh sama", () => {
    const { room } = setup(["A", "B", "C", "D"]);
    expect(() => new Client(room, "a")).toThrow(/sudah dipakai/);
    new Client(room, "E");
    expect(() => new Client(room, "F")).toThrow(/penuh/);
  });

  it("pemain yang keluar saat gilirannya dilewati, lalu hilang di ronde berikutnya", () => {
    const { bandar, pemain } = setup();
    const [a, b] = pemain as [Client, Client];
    bandar.do("start");
    pemain.forEach((p, i) => p.pick(i));
    bandar.do("stand");
    a.do("leave");
    expect(bandar.view.turnId).toBe(b.id);
    playToEnd([bandar, b]);
    vi.advanceTimersByTime(REVEAL_STEP_MS);
    expect(bandar.view.phase).toBe("selesai");
    bandar.do("start");
    expect(bandar.view.seats).toHaveLength(2);
  });

  it("putus lalu sambung lagi mendapat kursi dan kartu yang sama", () => {
    const { room, bandar, pemain } = setup();
    const a = pemain[0]!;
    bandar.do("start");
    pemain.forEach((p, i) => p.pick(i));
    const before = a.seat(a).cards;
    room.disconnect(a.id, a.send);
    expect(bandar.seat(a).connected).toBe(false);
    expect(room.resume("salah", a.send)).toBeNull();
    expect(room.resume(a.token, a.send)?.id).toBe(a.id);
    room.broadcast();
    expect(a.seat(a).cards).toEqual(before);
    vi.advanceTimersByTime(GONE_MS * 2);
    expect(bandar.seat(a).connected).toBe(true);
  });

  it("bandar putus lebih dari 3 menit menutup room", () => {
    const { room, bandar, pemain } = setup();
    room.disconnect(bandar.id, bandar.send);
    vi.advanceTimersByTime(GONE_MS);
    expect(pemain[0]!.closed).toMatch(/Bandar/);
    expect(onClose).toHaveBeenCalled();
  });

  it("koin habis: tidak ikut ronde sampai diisi bandar, dan tidak pernah minus", () => {
    for (let seed = 0; seed < 40; seed++) {
      const { room, bandar, pemain, all } = setup(["A", "B"], seed, { x1: 5000, bandarCoins: 9000, pemainCoins: 5000 });
      for (let i = 0; i < 12 && bandar.view.can.start; i++) {
        bandar.do("start");
        vi.advanceTimersByTime(PICK_MS);
        playToEnd(all);
        vi.advanceTimersByTime(OPEN_MS * 4);
        expect(bandar.view.phase).toBe("selesai");
        expect(bandar.view.seats.every((s) => s.coins >= 0)).toBe(true);
        expect(bandar.view.seats.reduce((n, s) => n + s.coins, 0)).toBe(19000);
      }
      const broke = pemain.find((p) => bandar.seat(p).coins === 0);
      if (broke) {
        room.handle(bandar.id, { t: "refill", id: broke.id });
        expect(bandar.seat(broke).coins).toBe(5000);
      }
      bandar.do("resetCoins");
      expect(bandar.view.seats.map((s) => s.coins)).toEqual([9000, 5000, 5000]);
    }
  });
});
