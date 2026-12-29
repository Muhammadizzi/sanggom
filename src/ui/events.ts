import type { HandKind } from "../game/hand";
import type { RoomView } from "../net/protocol";

/** Kejadian yang pantas diberi suara atau animasi, disimpulkan dari dua keadaan berurutan. */
export type GameEvent =
  | { t: "masuk" }
  | { t: "kocok" }
  | { t: "porsi"; id: string }
  | { t: "ambil"; id: string }
  | { t: "sudah"; id: string }
  | { t: "giliranmu" }
  | { t: "buka"; id: string; name: string; kind: HandKind }
  | { t: "koin"; from: string; to: string }
  /** Hasil ronde untuk kamu sendiri. */
  | { t: "hasil"; delta: number };

export function diffViews(prev: RoomView | null, next: RoomView): GameEvent[] {
  if (!prev || prev.code !== next.code) return [];
  const events: GameEvent[] = [];
  const before = new Map(prev.seats.map((s) => [s.id, s]));

  if (next.phase === "lobby") {
    if (next.seats.some((s) => !before.has(s.id))) events.push({ t: "masuk" });
    return events;
  }
  if (next.roundNo !== prev.roundNo) return next.phase === "pilih" ? [{ t: "kocok" }] : [];

  next.portions.forEach((id, i) => {
    if (id && !prev.portions[i]) events.push({ t: "porsi", id });
  });

  const bandar = next.seats[0]!;
  for (const seat of next.seats) {
    const old = before.get(seat.id);
    if (!old) continue;
    if (prev.phase === "giliran") {
      if (seat.cardCount > old.cardCount) events.push({ t: "ambil", id: seat.id });
      if (seat.done && !old.done) events.push({ t: "sudah", id: seat.id });
    }
    if (seat.result && !old.result) {
      events.push({ t: "buka", id: seat.id, name: seat.name, kind: seat.result.kind });
    }
    if (seat.delta && old.delta === null) {
      if (seat !== bandar) {
        events.push(
          seat.delta > 0 ? { t: "koin", from: bandar.id, to: seat.id } : { t: "koin", from: seat.id, to: bandar.id },
        );
      }
      if (seat.id === next.you) events.push({ t: "hasil", delta: seat.delta });
    }
  }

  if ((next.can.stand && !prev.can.stand) || (next.can.reveal && !prev.can.reveal)) events.push({ t: "giliranmu" });
  return events;
}
