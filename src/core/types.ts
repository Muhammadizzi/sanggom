/** Tipe dasar kartu remi (52 kartu). Tidak bergantung pada aturan game tertentu. */

export const SUITS = ["spades", "hearts", "diamonds", "clubs"] as const;
export type Suit = (typeof SUITS)[number];

/** 2-10 angka biasa, 11 = J, 12 = Q, 13 = K, 14 = As (Ace). */
export const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] as const;
export type Rank = (typeof RANKS)[number];

export interface Card {
  readonly rank: Rank;
  readonly suit: Suit;
}

/** Fungsi yang mengembalikan angka acak [0, 1). Dipakai agar shuffle bisa dites dengan seed. */
export type Rng = () => number;
