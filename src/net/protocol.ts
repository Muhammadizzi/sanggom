import type { Card } from "../core/types";
import type { HandResult } from "../game/hand";
import type { RoundPhase } from "../game/round";

/** Pesan yang lewat WebSocket. Dipakai bersama oleh server dan tampilan. */

export const WS_PATH = "/ws";
export const CODE_LENGTH = 4;
export const NAME_MAX = 12;
/** Jumlah karakter hewan yang tersedia. */
export const LOOKS = 8;
export const PING_MS = 20_000;

export interface RoomConfig {
  /** Koin untuk bayaran x1. */
  x1: number;
  bandarCoins: number;
  pemainCoins: number;
}

export const DEFAULT_CONFIG: RoomConfig = { x1: 1000, bandarCoins: 20000, pemainCoins: 8000 };
export const COIN_MAX = 100_000_000;

export type ClientMessage =
  | { t: "create"; name: string; config: RoomConfig }
  | { t: "join"; code: string; name: string }
  | { t: "resume"; code: string; token: string }
  | { t: "start" }
  | { t: "pick"; portion: number }
  | { t: "draw" }
  | { t: "stand" }
  | { t: "reveal" }
  | { t: "refill"; id: string }
  | { t: "resetCoins" }
  | { t: "leave" }
  /** Tanda masih tersambung. Dijawab dengan pong. */
  | { t: "ping" };

export type ServerMessage =
  /** lanUrl terisi kalau server dibuka lewat localhost, supaya link undangan bisa dipakai HP lain. */
  | { t: "joined"; code: string; token: string; lanUrl: string | null }
  | { t: "state"; view: RoomView }
  | { t: "error"; message: string }
  | { t: "pong" }
  /** Kamu tidak lagi ada di room ini. */
  | { t: "closed"; message: string };

export interface SeatView {
  id: string;
  name: string;
  /** Nomor karakter hewan, lihat src/ui/avatar.ts. */
  look: number;
  role: "bandar" | "pemain";
  coins: number;
  connected: boolean;
  /** false = menunggu ronde berikutnya atau koinnya habis. */
  inRound: boolean;
  cardCount: number;
  /** null = kamu tidak boleh melihat kartu ini. */
  cards: Card[] | null;
  done: boolean;
  /** Terisi setelah kartunya dibuka. */
  result: HandResult | null;
  /** Koin yang didapat (+) atau dibayar (-). Untuk bandar, terisi setelah semua terbuka. */
  delta: number | null;
  multiplier: number | null;
}

export interface RoomView {
  code: string;
  you: string;
  config: RoomConfig;
  roundNo: number;
  phase: "lobby" | RoundPhase;
  /** Indeks 0 selalu bandar, sisanya pemain searah jarum jam. */
  seats: SeatView[];
  /** Per porsi: id pengambilnya, atau null kalau masih bebas. */
  portions: (string | null)[];
  pileCount: number;
  turnId: string | null;
  /** Sisa waktu saat pesan dikirim, dalam milidetik. */
  remainingMs: number | null;
  durationMs: number | null;
  can: { start: boolean; pick: boolean; draw: boolean; stand: boolean; reveal: boolean };
}
