import { TARGET, type HandKind, type HandResult } from "./hand";

const MULTIPLIER: Record<HandKind, number> = { lewat: 1, biasa: 1, pas30: 2, murni: 3 };

function strength(hand: HandResult): number {
  switch (hand.kind) {
    case "lewat":
      return 0;
    case "biasa":
      return hand.total;
    case "pas30":
      return TARGET;
    case "murni":
      return TARGET + 1;
  }
}

/**
 * Hasil satu pemain melawan bandar, dari sisi pemain.
 * +1 / +2 / +3 = pemain dibayar, -1 / -2 / -3 = pemain membayar.
 * Nilai sama selalu dimenangkan bandar.
 */
export function compareWithBandar(bandar: HandResult, pemain: HandResult): number {
  const pemainWins = strength(pemain) > strength(bandar);
  return pemainWins ? MULTIPLIER[pemain.kind] : -MULTIPLIER[bandar.kind];
}

export interface Payment {
  id: string;
  /** Pengali dari sisi pemain, lihat compareWithBandar. */
  multiplier: number;
  /** Koin yang benar-benar berpindah, dari sisi pemain. */
  delta: number;
}

/**
 * Yang kalah membayar bandar dulu, lalu bandar membayar yang menang sesuai urutan duduk.
 * Tidak ada koin yang bisa minus: kalau kurang, dibayar sebanyak yang tersisa.
 */
export function settlePayments(
  bandarCoins: number,
  pemain: readonly { id: string; coins: number; multiplier: number }[],
  x1: number,
): { payments: Payment[]; bandarDelta: number } {
  let pot = bandarCoins;
  const deltas = new Map<string, number>();

  for (const p of pemain) {
    if (p.multiplier >= 0) continue;
    const paid = Math.min(p.coins, -p.multiplier * x1);
    pot += paid;
    deltas.set(p.id, -paid);
  }
  for (const p of pemain) {
    if (p.multiplier <= 0) continue;
    const paid = Math.min(pot, p.multiplier * x1);
    pot -= paid;
    deltas.set(p.id, paid);
  }

  return {
    payments: pemain.map((p) => ({
      id: p.id,
      multiplier: p.multiplier,
      delta: (deltas.get(p.id) ?? 0) || 0,
    })),
    bandarDelta: pot - bandarCoins,
  };
}
