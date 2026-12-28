import { RANKS, SUITS, type Card, type Rng } from "./types";

/** Membuat 52 kartu standar, urut. */
export function createStandardDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit });
    }
  }
  return deck;
}

/** Fisher-Yates shuffle. Mengembalikan array baru, tidak mengubah input. */
export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const a = result[i] as T;
    const b = result[j] as T;
    result[i] = b;
    result[j] = a;
  }
  return result;
}

/** Ambil `count` kartu dari atas deck. Mengembalikan kartu yang diambil dan sisa deck. */
export function draw(
  deck: readonly Card[],
  count: number,
): { drawn: Card[]; rest: Card[] } {
  if (count > deck.length) {
    throw new Error(`Deck tidak cukup: minta ${count}, sisa ${deck.length}`);
  }
  return { drawn: deck.slice(0, count), rest: deck.slice(count) };
}
