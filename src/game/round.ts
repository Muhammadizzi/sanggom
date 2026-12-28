import { createStandardDeck, shuffle } from "../core/deck";
import type { Card, Rng } from "../core/types";
import { handTotal, MAX_CARDS, TARGET } from "./hand";

export const PORTION_SIZE = 3;
/** 6 orang x 7 kartu = 42, jadi tumpukan 52 kartu tidak pernah habis. */
export const MAX_PEOPLE = 6;

/**
 * pilih    pemain berebut porsi kartu
 * giliran  bandar lalu pemain bergantian ambil / sudah
 * buka     semua sudah, kartu dibuka satu per satu mulai dari bandar
 * selesai  semua kartu terbuka
 */
export type RoundPhase = "pilih" | "giliran" | "buka" | "selesai";

export interface Seat {
  readonly id: string;
  readonly cards: readonly Card[];
  readonly portion: number | null;
  readonly done: boolean;
}

export interface Round {
  readonly phase: RoundPhase;
  readonly portions: readonly (readonly Card[])[];
  /** Tumpukan tengah. Kartu berikutnya ada di indeks 0. */
  readonly pile: readonly Card[];
  /** Indeks 0 selalu bandar, sisanya pemain searah jarum jam. */
  readonly seats: readonly Seat[];
  readonly turn: number;
  /** Jumlah kursi yang kartunya sudah dibuka. */
  readonly revealed: number;
}

/** Aksi yang tidak sah. Pesannya aman ditampilkan ke pemain. */
export class RuleError extends Error {}

export function createRound(bandarId: string, pemainIds: readonly string[], rng: Rng): Round {
  const people = pemainIds.length + 1;
  if (pemainIds.length < 1) throw new RuleError("Butuh minimal 1 pemain untuk mulai.");
  if (people > MAX_PEOPLE) throw new RuleError(`Maksimal ${MAX_PEOPLE} orang termasuk bandar.`);

  const deck = shuffle(createStandardDeck(), rng);
  const portions = Array.from({ length: people }, (_, i) =>
    deck.slice(i * PORTION_SIZE, (i + 1) * PORTION_SIZE),
  );
  return {
    phase: "pilih",
    portions,
    pile: deck.slice(people * PORTION_SIZE),
    seats: [bandarId, ...pemainIds].map((id) => ({ id, cards: [], portion: null, done: false })),
    turn: 0,
    revealed: 0,
  };
}

export function freePortions(round: Round): number[] {
  const taken = new Set(round.seats.map((s) => s.portion));
  return round.portions.map((_, i) => i).filter((i) => !taken.has(i));
}

export function pickPortion(round: Round, id: string, portion: number): Round {
  if (round.phase !== "pilih") throw new RuleError("Bukan waktunya memilih porsi.");
  const index = seatIndex(round, id);
  if (index === 0) throw new RuleError("Bandar mendapat porsi terakhir.");
  if (round.seats[index]!.portion !== null) throw new RuleError("Kamu sudah memilih porsi.");
  if (!freePortions(round).includes(portion)) throw new RuleError("Porsi itu sudah diambil. Pilih yang lain.");

  let next = takePortion(round, index, portion);
  if (next.seats.slice(1).every((s) => s.portion !== null)) {
    next = { ...takePortion(next, 0, freePortions(next)[0]!), phase: "giliran", turn: 0 };
  }
  return next;
}

/** Beri porsi acak ke pemain yang belum memilih (semua, atau hanya `onlyId`). */
export function pickForAbsent(round: Round, rng: Rng, onlyId?: string): Round {
  let next = round;
  for (const seat of round.seats.slice(1)) {
    if (seat.portion !== null || (onlyId !== undefined && seat.id !== onlyId)) continue;
    const free = freePortions(next);
    next = pickPortion(next, seat.id, free[Math.floor(rng() * free.length)]!);
  }
  return next;
}

export function canDraw(round: Round, id: string): boolean {
  const seat = round.seats[round.turn];
  return (
    round.phase === "giliran" &&
    seat?.id === id &&
    seat.cards.length < MAX_CARDS &&
    handTotal(seat.cards) < TARGET
  );
}

export function drawCard(round: Round, id: string): Round {
  assertTurn(round, id);
  if (!canDraw(round, id)) throw new RuleError("Kamu tidak bisa ambil kartu lagi. Tekan Sudah.");

  const [card, ...pile] = round.pile;
  const next = updateSeat({ ...round, pile }, round.turn, (s) => ({ ...s, cards: [...s.cards, card!] }));
  return next.seats[next.turn]!.cards.length === MAX_CARDS ? finishTurn(next) : next;
}

export function stand(round: Round, id: string): Round {
  assertTurn(round, id);
  return finishTurn(round);
}

/** Buka kartu kursi berikutnya. Yang pertama selalu bandar. */
export function revealNext(round: Round): Round {
  if (round.phase !== "buka") throw new RuleError("Belum waktunya membuka kartu.");
  const revealed = round.revealed + 1;
  return { ...round, revealed, phase: revealed >= round.seats.length ? "selesai" : "buka" };
}

function finishTurn(round: Round): Round {
  const next = updateSeat(round, round.turn, (s) => ({ ...s, done: true }));
  const isLast = next.turn === next.seats.length - 1;
  return isLast ? { ...next, phase: "buka" } : { ...next, turn: next.turn + 1 };
}

function takePortion(round: Round, index: number, portion: number): Round {
  return updateSeat(round, index, (s) => ({ ...s, portion, cards: round.portions[portion]! }));
}

function updateSeat(round: Round, index: number, change: (seat: Seat) => Seat): Round {
  return { ...round, seats: round.seats.map((s, i) => (i === index ? change(s) : s)) };
}

function seatIndex(round: Round, id: string): number {
  const index = round.seats.findIndex((s) => s.id === id);
  if (index < 0) throw new RuleError("Kamu ikut mulai ronde berikutnya.");
  return index;
}

function assertTurn(round: Round, id: string): void {
  if (round.phase !== "giliran") throw new RuleError("Bukan waktunya mengambil kartu.");
  if (seatIndex(round, id) !== round.turn) throw new RuleError("Belum giliran kamu.");
}
