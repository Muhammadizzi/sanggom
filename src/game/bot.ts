import { cardToString } from "../core/card";
import { createStandardDeck } from "../core/deck";
import type { RoomView } from "../net/protocol";
import { cardValue, classify, handTotal, isRaja, MAX_CARDS, TARGET, type HandResult } from "./hand";
import { PORTION_SIZE } from "./round";
import { compareWithBandar } from "./settle";

/**
 * Cara berpikir bot. Masukannya RoomView milik bot itu sendiri, persis seperti yang diterima orang,
 * jadi bot tidak mungkin mengintip kartu bandar, kartu pemain (kalau dia bandar), atau isi tumpukan.
 */

/** Warga pos ronda. `nerve` membuat gaya mainnya berbeda-beda. */
export const BOT_CHARACTERS: readonly { name: string; nerve: number }[] = [
  { name: "Pak RT", nerve: -0.2 },
  { name: "Kang Ujang", nerve: 0.25 },
  { name: "Mbak Sri", nerve: 0 },
  { name: "Cak Kus", nerve: 0.15 },
  { name: "Bang Togar", nerve: 0.35 },
  { name: "Mas Gito", nerve: -0.1 },
  { name: "Bude Yem", nerve: -0.3 },
  { name: "Bli Made", nerve: 0 },
];

/**
 * Bandar bot sengaja bermain lebih hati-hati dari yang terbaik.
 * Dalam simulasi, pemain yang bagus hampir impas melawannya (sekitar -0,03 x1 per ronde).
 */
export const BANDAR_NERVE = -0.5;

/** Peluang kartu berikutnya. */
interface Odds {
  value: number;
  raja: boolean;
  chance: number;
}

interface Outcome {
  hand: HandResult;
  chance: number;
}

/**
 * true = ambil kartu lagi.
 * `nerve` adalah gaya main: positif lebih nekat, negatif lebih hati-hati, dalam satuan bayaran x1.
 */
export function wantsCard(view: RoomView, nerve = 0): boolean {
  const me = view.seats.find((s) => s.id === view.you)!;
  if (!view.can.draw || !me.cards) return false;

  const total = handTotal(me.cards);
  const highest = 10;
  if (total + highest <= TARGET) return true;

  const odds = unseenCards(view);
  const isBandar = me.role === "bandar";
  // Pemain tahu berapa kartu yang dipegang bandar. Bandar jalan duluan, jadi belum tahu apa-apa.
  const rivals = likelyHands(odds, isBandar ? null : view.seats[0]!.cardCount);

  const worth = (mine: HandResult) =>
    rivals.reduce(
      (sum, { hand, chance }) => sum + chance * (isBandar ? -compareWithBandar(mine, hand) : compareWithBandar(hand, mine)),
      0,
    );

  const memo = new Map<number, number>();
  const stay = (t: number, n: number, raja: boolean) => worth(classify(t, n, raja));
  const draw = (t: number, n: number, raja: boolean) =>
    odds.reduce((sum, o) => sum + o.chance * best(t + o.value, n + 1, raja || o.raja), 0);
  const best = (t: number, n: number, raja: boolean): number => {
    if (t >= TARGET || n === MAX_CARDS) return stay(t, n, raja);
    const key = t * 16 + n * 2 + Number(raja);
    let value = memo.get(key);
    if (value === undefined) {
      value = Math.max(stay(t, n, raja), draw(t, n, raja));
      memo.set(key, value);
    }
    return value;
  };

  const raja = me.cards.some(isRaja);
  return draw(total, me.cards.length, raja) + nerve > stay(total, me.cards.length, raja);
}

/** Kartu yang belum terlihat oleh bot, digabung menurut nilainya. */
function unseenCards(view: RoomView): Odds[] {
  const seen = new Set(view.seats.flatMap((s) => s.cards ?? []).map(cardToString));
  const groups = new Map<string, Odds>();
  const unseen = createStandardDeck().filter((c) => !seen.has(cardToString(c)));
  for (const card of unseen) {
    const value = cardValue(card);
    const raja = isRaja(card);
    const key = `${value}${raja}`;
    const group = groups.get(key) ?? { value, raja, chance: 0 };
    group.chance += 1 / unseen.length;
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** Kebiasaan umum pemain: berhenti di 23 ke atas, tapi mengejar murni kalau tinggal satu kartu. */
function usuallyDraws(total: number, count: number, raja: boolean): boolean {
  if (count >= MAX_CARDS || total >= TARGET) return false;
  return total <= 22 || (!raja && count === MAX_CARDS - 1 && total <= 25);
}

/** Perkiraan kartu akhir lawan. Kalau jumlah kartunya diketahui, hanya yang cocok yang dihitung. */
function likelyHands(odds: readonly Odds[], count: number | null): Outcome[] {
  const finished: (Outcome & { count: number })[] = [];
  let open = new Map<number, number>([[0, 1]]);
  for (let n = 0; n <= MAX_CARDS && open.size > 0; n++) {
    const next = new Map<number, number>();
    for (const [key, chance] of open) {
      const total = key >> 1;
      const raja = (key & 1) === 1;
      if (n >= PORTION_SIZE && !usuallyDraws(total, n, raja)) {
        finished.push({ hand: classify(total, n, raja), chance, count: n });
        continue;
      }
      for (const o of odds) {
        const to = ((total + o.value) << 1) | Number(raja || o.raja);
        next.set(to, (next.get(to) ?? 0) + chance * o.chance);
      }
    }
    open = next;
  }
  const matching = count === null ? finished : finished.filter((f) => f.count === count);
  const sum = matching.reduce((s, f) => s + f.chance, 0);
  return matching.map(({ hand, chance }) => ({ hand, chance: chance / sum }));
}
