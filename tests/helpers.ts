import type { Card, Rank, Suit } from "../src/core/types";

const SUIT: Record<string, Suit> = { s: "spades", h: "hearts", d: "diamonds", c: "clubs" };
const FACE: Record<string, Rank> = { J: 11, Q: 12, K: 13, A: 14 };

/** cards("Kh 5h 5c") → tiga kartu. */
export function cards(text: string): Card[] {
  return text.split(" ").map((t) => {
    const label = t.slice(0, -1);
    return { rank: FACE[label] ?? (Number(label) as Rank), suit: SUIT[t.slice(-1)]! };
  });
}
