import { describe, expect, it } from "vitest";
import { cardToString } from "../src/core/card";
import { createStandardDeck, shuffle } from "../src/core/deck";
import { handTotal } from "../src/game/hand";
import * as R from "../src/game/round";
import { createSeededRng } from "../src/utils/random";
import { cards } from "./helpers";

const start = (n: number, seed = 1) =>
  R.createRound("b", Array.from({ length: n }, (_, i) => `p${i + 1}`), createSeededRng(seed));
const allCards = (r: R.Round) => [...r.pile, ...r.seats.flatMap((s) => s.cards)].map(cardToString);

describe("deck", () => {
  it("52 kartu unik, dan hasil kocokan tetap untuk seed yang sama", () => {
    expect(new Set(createStandardDeck().map(cardToString)).size).toBe(52);
    const go = () => shuffle(createStandardDeck(), createSeededRng(42)).map(cardToString);
    expect(go()).toEqual(go());
  });
});

describe("memilih porsi", () => {
  it("membagi satu porsi isi 3 kartu per orang", () => {
    const r = start(4);
    expect(r.portions.map((p) => p.length)).toEqual([3, 3, 3, 3, 3]);
    expect(r.pile).toHaveLength(37);
  });
  it("siapa cepat dia dapat, bandar mendapat yang terakhir", () => {
    let r = R.pickPortion(start(2), "p2", 0);
    expect(() => R.pickPortion(r, "p1", 0)).toThrow(/sudah diambil/);
    expect(() => R.pickPortion(r, "p2", 1)).toThrow(/sudah memilih/);
    expect(() => R.pickPortion(r, "b", 1)).toThrow(/terakhir/);
    r = R.pickPortion(r, "p1", 2);
    expect(r.phase).toBe("giliran");
    expect(r.seats.map((s) => s.portion)).toEqual([1, 2, 0]);
  });
  it("menolak lebih dari 6 orang atau tanpa pemain", () => {
    expect(start(5).seats).toHaveLength(6);
    expect(() => start(6)).toThrow();
    expect(() => start(0)).toThrow();
  });
});

describe("giliran", () => {
  const ready = () => R.pickForAbsent(start(2), createSeededRng(3));
  /** Atur isi tangan bandar dan tumpukan supaya kasusnya pasti. */
  const rig = (hand: string, pile: string): R.Round => {
    const r = ready();
    return { ...r, pile: cards(pile), seats: r.seats.map((s, i) => (i === 0 ? { ...s, cards: cards(hand) } : s)) };
  };

  it("bandar dulu, lalu pemain berurutan, lalu buka kartu", () => {
    let r = ready();
    expect(() => R.drawCard(r, "p1")).toThrow(/Belum giliran/);
    for (const id of ["b", "p1", "p2"]) r = R.stand(r, id);
    expect(r.phase).toBe("buka");
    expect(() => R.drawCard(r, "p2")).toThrow();
    for (let i = 1; i <= 3; i++) r = R.revealNext(r);
    expect(r.phase).toBe("selesai");
  });
  it("sudah berarti tidak bisa ambil lagi", () => {
    expect(() => R.drawCard(R.stand(ready(), "b"), "b")).toThrow();
  });
  it("kartu ke-7 otomatis sudah", () => {
    const r = R.drawCard(rig("2s 2h 2d 3s 3h 3d", "As 5s 6s"), "b");
    expect(r.seats[0]).toMatchObject({ done: true });
    expect(r.turn).toBe(1);
  });
  it("lewat 30 tidak otomatis selesai, tapi tidak bisa ambil lagi", () => {
    const r = R.drawCard(rig("Ks Kh 5d", "9s 5s 6s"), "b");
    expect(handTotal(r.seats[0]!.cards)).toBe(34);
    expect(r.turn).toBe(0);
    expect(() => R.drawCard(r, "b")).toThrow(/Sudah/);
    expect(R.stand(r, "b").turn).toBe(1);
  });
});

describe("simulasi", () => {
  it("5.000 ronde acak selalu selesai tanpa kartu hilang atau dobel", () => {
    const rng = createSeededRng(2026);
    for (let i = 0; i < 5000; i++) {
      const n = 1 + Math.floor(rng() * 5);
      let r = R.pickForAbsent(R.createRound("b", Array.from({ length: n }, (_, k) => `p${k}`), rng), rng);
      while (r.phase === "giliran") {
        const id = r.seats[r.turn]!.id;
        r = R.canDraw(r, id) && rng() < 0.8 ? R.drawCard(r, id) : R.stand(r, id);
      }
      expect(r.phase).toBe("buka");
      if (new Set(allCards(r)).size !== 52 || r.seats.some((s) => s.cards.length > 7)) {
        throw new Error(`Ronde ${i} rusak`);
      }
    }
  });
});
