import type { Card } from "../core/types";

export const TARGET = 30;
export const MAX_CARDS = 7;

export type HandKind = "lewat" | "biasa" | "pas30" | "murni";

export interface HandResult {
  total: number;
  kind: HandKind;
}

/** Raja = J, Q, K. */
export function isRaja(card: Card): boolean {
  return card.rank >= 11 && card.rank <= 13;
}

/** As = 1, raja = 10, sisanya sesuai angka. */
export function cardValue(card: Card): number {
  if (card.rank === 14) return 1;
  return isRaja(card) ? 10 : card.rank;
}

export function handTotal(cards: readonly Card[]): number {
  return cards.reduce((sum, card) => sum + cardValue(card), 0);
}

export function evaluateHand(cards: readonly Card[]): HandResult {
  return classify(handTotal(cards), cards.length, cards.some(isRaja));
}

export function classify(total: number, count: number, hasRaja: boolean): HandResult {
  if (total > TARGET) return { total, kind: "lewat" };
  if (count === MAX_CARDS && !hasRaja) return { total, kind: "murni" };
  if (total === TARGET) return { total, kind: "pas30" };
  return { total, kind: "biasa" };
}
