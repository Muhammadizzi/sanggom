import { describe, expect, it } from "vitest";
import { evaluateHand } from "../src/game/hand";
import { compareWithBandar, settlePayments } from "../src/game/settle";
import { cards } from "./helpers";

const MURNI = evaluateHand(cards("3s 3c 3d As 2h 4h 5h")); // 21
const PAS = evaluateHand(cards("Ks Qh Jd"));
const LEWAT = evaluateHand(cards("Ks Qh 9d 5d")); // 34
const N27 = evaluateHand(cards("Kh 5h 5c 7h"));
const N28 = evaluateHand(cards("Kh Qh 8c"));

describe("nilai kartu", () => {
  it("As 1, poker (2) 2, raja 10", () => {
    expect(evaluateHand(cards("As 2h")).total).toBe(3);
    expect(evaluateHand(cards("Js Qs Ks")).total).toBe(30);
    expect(evaluateHand(cards("Kh 5h 5c"))).toEqual({ total: 20, kind: "biasa" });
  });
  it("mengenali pas 30 dan lewat 30", () => {
    expect(PAS.kind).toBe("pas30");
    expect(LEWAT).toEqual({ total: 34, kind: "lewat" });
  });
});

describe("murni", () => {
  it("7 kartu tanpa raja, total 30 atau kurang", () => {
    expect(MURNI).toEqual({ total: 21, kind: "murni" });
    expect(evaluateHand(cards("10s As Ah 2s 3h 4d 9c"))).toEqual({ total: 30, kind: "murni" });
  });
  it("gagal kalau ada raja, lewat 30, atau kurang dari 7 kartu", () => {
    expect(evaluateHand(cards("Ks As Ah Ad 2s 2h 3d")).kind).toBe("biasa");
    expect(evaluateHand(cards("Ks As Ah Ad 2s 5h 10d")).kind).toBe("pas30");
    expect(evaluateHand(cards("10s 9h Ah 2s 3h 4d 9c")).kind).toBe("lewat");
    expect(evaluateHand(cards("3s 3c 3d As 2h 4h")).kind).toBe("biasa");
  });
});

describe("pemain melawan bandar", () => {
  it("contoh dari pembuat game: bandar 28", () => {
    expect([LEWAT, N28, PAS, MURNI].map((p) => compareWithBandar(N28, p))).toEqual([-1, -1, 2, 3]);
  });
  it("seri 27 lawan 27 dimenangkan bandar", () => expect(compareWithBandar(N27, N27)).toBe(-1));
  it("bandar pas 30: semua bayar x2 kecuali yang murni", () => {
    expect([LEWAT, N28, PAS, MURNI].map((p) => compareWithBandar(PAS, p))).toEqual([-2, -2, -2, 3]);
  });
  it("bandar murni: semua bayar x3 termasuk yang murni", () => {
    expect([LEWAT, N28, PAS, MURNI].map((p) => compareWithBandar(MURNI, p))).toEqual([-3, -3, -3, -3]);
  });
  it("bandar lewat 30: yang ikut lewat tetap bayar x1", () => {
    expect([LEWAT, N28, PAS, MURNI].map((p) => compareWithBandar(LEWAT, p))).toEqual([-1, 1, 2, 3]);
  });
});

describe("pembayaran koin", () => {
  const four = [-1, -1, 2, 3].map((multiplier, i) => ({ id: `p${i + 1}`, coins: 8000, multiplier }));
  it("contoh bandar 28 dengan x1 = 1.000", () => {
    const r = settlePayments(20000, four, 1000);
    expect(r.payments.map((p) => p.delta)).toEqual([-1000, -1000, 2000, 3000]);
    expect(r.bandarDelta).toBe(-3000);
  });
  it("yang kalah bayar dulu, lalu bandar bayar sampai koinnya habis", () => {
    const r = settlePayments(1000, four, 1000);
    expect(r.payments.map((p) => p.delta)).toEqual([-1000, -1000, 2000, 1000]);
    expect(r.bandarDelta).toBe(-1000);
  });
  it("pemain yang koinnya kurang bayar sebanyak yang tersisa", () => {
    const r = settlePayments(0, [{ id: "a", coins: 2000, multiplier: -3 }], 1000);
    expect(r).toEqual({ payments: [{ id: "a", multiplier: -3, delta: -2000 }], bandarDelta: 2000 });
  });
});
