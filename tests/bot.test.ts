import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Hub, type RoomStore } from "../server/hub";
import type { RoomSnapshot } from "../server/room";
import type { Card } from "../src/core/types";
import { wantsCard } from "../src/game/bot";
import { handTotal } from "../src/game/hand";
import type { BotSetup, ClientMessage, RoomView, ServerMessage } from "../src/net/protocol";
import { cards } from "./helpers";

const config = { x1: 1000, bandarCoins: 20000, pemainCoins: 8000 };

function phone(hub: Hub) {
  const got: ServerMessage[] = [];
  const link = hub.connect({ send: (t) => void got.push(JSON.parse(t)), close() {} });
  const last = <T extends ServerMessage["t"]>(t: T) =>
    got.filter((m): m is Extract<ServerMessage, { t: T }> => m.t === t).at(-1);
  return {
    got,
    last,
    say: (m: ClientMessage) => link.receive(JSON.stringify(m)),
    get view(): RoomView {
      return last("state")!.view;
    },
    get me() {
      return this.view.seats.find((s) => s.id === this.view.you)!;
    },
  };
}
function solo(bots: BotSetup, hub = new Hub()) {
  const p = phone(hub);
  p.say({ t: "create", name: "Izzi", config, bots });
  return p;
}
/** Majukan waktu sampai syaratnya terpenuhi. */
function until(done: () => boolean, max = 200_000) {
  for (let t = 0; t < max; t += 100) {
    if (done()) return;
    vi.advanceTimersByTime(100);
  }
  throw new Error("Tidak pernah tercapai");
}
function playRound(p: ReturnType<typeof phone>) {
  until(() => {
    if (p.view.can.pick) p.say({ t: "pick", portion: p.view.portions.indexOf(null) });
    if (p.view.can.stand) p.say({ t: "stand" });
    if (p.view.can.reveal) p.say({ t: "reveal" });
    return p.view.phase === "selesai";
  });
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("cara berpikir bot", () => {
  const seenBy = (role: "pemain" | "bandar", hand: Card[], bandarCount = 4) =>
    ({
      you: "me",
      can: { draw: true },
      seats:
        role === "bandar"
          ? [{ id: "me", role, cards: hand, cardCount: hand.length }]
          : [
              { id: "b", role: "bandar", cards: null, cardCount: bandarCount },
              { id: "me", role, cards: hand, cardCount: hand.length },
            ],
    }) as unknown as RoomView;

  it("selalu ambil selama tidak mungkin lewat 30, segugup apa pun", () => {
    for (const role of ["pemain", "bandar"] as const) {
      expect(wantsCard(seenBy(role, cards("Kh 5h 5c")), -9)).toBe(true);
      expect(wantsCard(seenBy(role, cards("3s 3c 3d")), -9)).toBe(true);
    }
  });
  it("berhenti di nilai tinggi kalau tidak ada yang dikejar", () => {
    for (const role of ["pemain", "bandar"] as const) expect(wantsCard(seenBy(role, cards("Kh Qh 9c")))).toBe(false);
  });
  it("mengejar murni kalau tinggal satu kartu", () => {
    expect(wantsCard(seenBy("pemain", cards("6s 5h 4d 3c 2s 3h")))).toBe(true); // 23 tanpa raja
    expect(wantsCard(seenBy("bandar", cards("Ks 5h 3d 3c 2s 2h"), 0))).toBe(false); // 25 dengan raja
  });
});

describe("lawan bot", () => {
  it.each([
    [{ count: 1, role: "pemain" }, 2],
    [{ count: 5, role: "pemain" }, 6],
    [{ count: 1, role: "bandar" }, 2],
    [{ count: 5, role: "bandar" }, 6],
  ] as [BotSetup, number][])("%o langsung mulai dan selesai sampai akhir", (setup, people) => {
    const p = solo(setup);
    expect(p.view.phase).toBe("pilih");
    expect(p.view.seats).toHaveLength(people);
    expect(p.me.role).toBe(setup.role);
    expect(p.view.seats.filter((s) => s.role === "bandar")).toHaveLength(1);
    expect(p.view.seats.every((s) => s.bot === (s.id !== p.view.you))).toBe(true);
    expect(p.view.seats.map((s) => s.coins)).toEqual([20000, ...Array(people - 1).fill(8000)]);
    playRound(p);
    expect(p.view.can.start).toBe(true);
    p.say({ t: "start" });
    playRound(p);
    expect(p.view.roundNo).toBe(2);
  });

  it("orang selalu kebagian memilih porsi, walaupun semua bot sudah memilih", () => {
    const p = solo({ count: 5, role: "pemain" });
    vi.advanceTimersByTime(12_000);
    expect(p.view.phase).toBe("pilih");
    expect(p.view.portions.filter((x) => x === null)).toHaveLength(2);
    expect(p.view.can.pick).toBe(true);
  });

  it("bot bermain wajar: tidak pernah berhenti di 20 ke bawah, dan ada jeda berpikir", () => {
    for (let i = 0; i < 25; i++) {
      const p = solo({ count: 5, role: "bandar" });
      playRound(p);
      for (const seat of p.view.seats.slice(1)) {
        expect(handTotal(seat.cards!) > 20 || seat.cardCount === 7).toBe(true);
      }
    }
    const p = solo({ count: 1, role: "pemain" });
    p.say({ t: "pick", portion: 0 });
    expect(p.view.turnId).toBe(p.view.seats[0]!.id);
    vi.advanceTimersByTime(900);
    expect(p.view.seats[0]).toMatchObject({ cardCount: 3, done: false });
  });

  it("kartu bandar bot tetap rahasia sampai dibuka", () => {
    for (let i = 0; i < 25; i++) {
      const p = solo({ count: 3, role: "pemain" });
      until(() => {
        if (p.view.can.pick) p.say({ t: "pick", portion: p.view.portions.indexOf(null) });
        if (p.view.can.stand) p.say({ t: "stand" });
        return p.view.phase === "buka";
      });
      const before = JSON.stringify(p.got);
      until(() => p.view.seats[0]!.cards !== null);
      for (const card of p.view.seats[0]!.cards!) expect(before.includes(JSON.stringify(card))).toBe(false);
    }
  });

  it("koin habis: bot mengisi sendiri, pembuat room bisa mengisi koinnya atau mengulang semua", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 400 && seen.size < 3; i++) {
      const p = phone(new Hub());
      p.say({ t: "create", name: "Izzi", config: { x1: 4000, bandarCoins: 8000, pemainCoins: 4000 }, bots: { count: 3, role: "pemain" } });
      playRound(p);
      const [bandar, ...rest] = p.view.seats;
      if (bandar!.coins === 0) {
        seen.add("bandar");
        expect(p.view.can.start).toBe(false);
        p.say({ t: "resetCoins" });
        expect(p.view.seats.map((s) => s.coins)).toEqual([8000, 4000, 4000, 4000]);
      } else if (p.me.coins === 0) {
        seen.add("aku");
        expect(p.view.can.start).toBe(false);
        p.say({ t: "refill", id: p.view.you });
        expect(p.me.coins).toBe(4000);
      } else if (rest.some((s) => s.bot && s.coins === 0)) {
        seen.add("bot");
      }
      expect(p.view.can.start).toBe(true);
      p.say({ t: "start" });
      expect(p.view.seats.every((s) => s.coins > 0 && s.inRound)).toBe(true);
    }
    expect([...seen].sort()).toEqual(["aku", "bandar", "bot"]);
  });
});

describe("bot di room bareng teman", () => {
  it("pembuat room bisa menambah dan mengeluarkan bot, orang lain tidak", () => {
    const hub = new Hub();
    const host = phone(hub);
    const budi = phone(hub);
    host.say({ t: "create", name: "Izzi", config });
    budi.say({ t: "join", code: host.view.code, name: "Budi" });
    budi.say({ t: "addBot" });
    expect(budi.last("error")!.message).toMatch(/pembuat room/);
    for (let i = 0; i < 4; i++) host.say({ t: "addBot" });
    expect(new Set(host.view.seats.map((s) => s.name)).size).toBe(6);
    host.say({ t: "addBot" });
    expect(host.last("error")!.message).toMatch(/penuh/);
    host.say({ t: "removeBot", id: host.view.seats[2]!.id });
    expect(host.view.seats).toHaveLength(5);
    host.say({ t: "removeBot", id: budi.view.you });
    expect(host.view.seats).toHaveLength(5);
  });

  it("room penuh: bot mengalah untuk teman yang masuk, juga di tengah ronde", () => {
    const hub = new Hub();
    const host = solo({ count: 5, role: "pemain" }, hub);
    const budi = phone(hub);
    budi.say({ t: "join", code: host.view.code, name: "Budi" });
    expect(budi.me.inRound).toBe(false);
    expect(budi.view.seats.every((s) => s.cards === null)).toBe(true);
    playRound(host);
    host.say({ t: "start" });
    expect(host.view.seats).toHaveLength(6);
    expect(budi.me.inRound).toBe(true);
    expect(host.view.seats[0]!.bot).toBe(true);
    host.say({ t: "leave" });
    expect(budi.last("closed")!.message).toMatch(/Pembuat room/);
  });

  it("server mati di tengah ronde: bot melanjutkan setelah menyala lagi", () => {
    const saved = new Map<string, string>();
    const store: RoomStore = { save: (r) => void saved.set(r.code, JSON.stringify(r)), remove: (c) => void saved.delete(c) };
    const p = solo({ count: 4, role: "pemain" }, new Hub(store));
    p.say({ t: "pick", portion: 0 });
    vi.advanceTimersByTime(5000);
    const hub = new Hub(store);
    hub.restore([...saved.values()].map((t) => JSON.parse(t) as RoomSnapshot));
    const again = phone(hub);
    again.say({ t: "resume", code: p.view.code, token: p.last("joined")!.token });
    expect(again.view.seats.filter((s) => s.bot && s.connected)).toHaveLength(4);
    expect(again.view.host).toBe(again.view.you);
    playRound(again);
    expect(again.view.phase).toBe("selesai");
  });
});
