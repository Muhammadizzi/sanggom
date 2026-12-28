import type { Card, Rank, Suit } from "./types";

const FACE: Partial<Record<Rank, string>> = { 11: "J", 12: "Q", 13: "K", 14: "A" };
const SUIT_NAME: Record<Suit, string> = {
  spades: "waru",
  hearts: "hati",
  diamonds: "wajik",
  clubs: "keriting",
};

export function rankLabel(rank: Rank): string {
  return FACE[rank] ?? String(rank);
}

export function isRedSuit(suit: Suit): boolean {
  return suit === "hearts" || suit === "diamonds";
}

/** Contoh: "K waru", "7 hati". */
export function cardToString(card: Card): string {
  return `${rankLabel(card.rank)} ${SUIT_NAME[card.suit]}`;
}
