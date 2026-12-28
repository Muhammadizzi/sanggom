import { handTotal, isRaja, MAX_CARDS, TARGET } from "../game/hand";
import { MAX_PEOPLE } from "../game/round";
import type { RoomView, SeatView } from "../net/protocol";
import { handRow, miniRow } from "./cards";
import { el } from "./dom";
import { coins, resultLabel, signedCoins } from "./format";

const button = (act: string, label: string, className = "btn", extra: Record<string, string | boolean> = {}) =>
  el("button", { class: className, type: "button", "data-act": act, ...extra }, label);

export function renderRoom(view: RoomView, online: boolean): HTMLElement {
  return el(
    "main",
    { class: "room" },
    topBar(view),
    !online && el("p", { class: "offline", role: "status" }, "Koneksi putus. Menyambung lagi…"),
    ...(view.phase === "lobby" ? lobby(view) : table(view)),
  );
}

function topBar(view: RoomView): HTMLElement {
  return el(
    "header",
    { class: "top" },
    el("span", { class: "top-code" }, "Room ", el("b", {}, view.code)),
    el("span", { class: "top-x1" }, `x1 = ${coins(view.config.x1)}`),
    button("rules", "Aturan", "link"),
    button("leave", "Keluar", "link"),
  );
}

// ---------- Lobby ----------

function lobby(view: RoomView): HTMLElement[] {
  const you = view.seats.find((s) => s.id === view.you)!;
  const isBandar = you.role === "bandar";
  const empty = MAX_PEOPLE - view.seats.length;
  return [
    el(
      "section",
      { class: "lobby" },
      el("p", {}, "Ajak teman masuk dengan kode ini"),
      el("p", { class: "big-code" }, view.code),
      button("share", "Bagikan link", "btn quiet"),
      el(
        "ul",
        { class: "people" },
        view.seats.map((s) =>
          el(
            "li",
            { "data-key": s.id, class: s.role },
            el("b", {}, s.name, s.id === view.you && " (kamu)"),
            el("span", {}, s.role === "bandar" ? "Bandar" : s.connected ? "Pemain" : "Terputus"),
            el("span", { class: "num" }, coins(s.coins)),
          ),
        ),
        empty > 0 && el("li", { class: "empty", "data-key": "empty" }, `Masih muat ${empty} orang lagi`),
      ),
    ),
    el(
      "section",
      { class: "dock" },
      isBandar
        ? button("start", view.can.start ? "Bagikan kartu" : "Tunggu pemain masuk", "btn wide", { disabled: !view.can.start })
        : el("p", { class: "note" }, "Tunggu bandar membagikan kartu."),
    ),
  ];
}

// ---------- Meja ----------

function table(view: RoomView): HTMLElement[] {
  const you = view.seats.find((s) => s.id === view.you)!;
  const bandar = view.seats[0]!;
  const others = view.seats.filter((s) => s !== you && s !== bandar);
  const picking = view.phase === "pilih";
  return [
    el(
      "section",
      { class: "felt" },
      you !== bandar && tile(bandar, view),
      statusStrip(view, you),
      picking ? portions(view) : el("div", { class: "tiles" }, others.map((s) => tile(s, view))),
    ),
    dock(view, you),
  ];
}

function statusText(view: RoomView, you: SeatView): string {
  const turn = view.seats.find((s) => s.id === view.turnId);
  switch (view.phase) {
    case "pilih":
      if (view.can.pick) return "Pilih satu porsi, siapa cepat dia dapat";
      return you.role === "bandar" ? "Pemain sedang memilih porsi" : "Menunggu yang lain memilih";
    case "giliran":
      if (turn === you) return "Giliran kamu";
      return turn?.role === "bandar" ? `Giliran bandar ${turn.name}` : `Giliran ${turn?.name ?? ""}`;
    case "buka":
      if (view.can.reveal) return "Semua sudah. Buka kartumu dulu.";
      return view.seats[0]!.result ? "Kartu dibuka satu per satu" : "Semua sudah. Bandar buka kartu duluan.";
    default:
      return `Ronde ${view.roundNo} selesai`;
  }
}

function statusStrip(view: RoomView, you: SeatView): HTMLElement {
  const timed = view.remainingMs !== null && (view.phase === "pilih" || view.phase === "giliran" || view.durationMs! > 5000);
  return el(
    "div",
    { class: `status${view.turnId === you.id || view.can.pick || view.can.reveal ? " yours" : ""}` },
    el("div", { class: "pile", role: "img", "aria-label": `Sisa tumpukan ${view.pileCount} kartu` }, el("b", {}, view.pileCount)),
    el(
      "div",
      { class: "status-main" },
      el("p", { "aria-live": "polite" }, statusText(view, you)),
      timed && el("div", { class: "timer", "data-key": `timer-${view.phase}` }, el("i", { "data-timer-bar": true })),
    ),
    timed && el("span", { class: "seconds", "data-key": "seconds", "data-timer-text": true }),
  );
}

function portions(view: RoomView): HTMLElement {
  const names = new Map(view.seats.map((s) => [s.id, s.id === view.you ? "Kamu" : s.name]));
  return el(
    "div",
    { class: "portions" },
    view.portions.map((takenBy, i) =>
      el(
        "button",
        {
          class: `portion${takenBy ? " taken" : ""}`,
          type: "button",
          "data-act": "pick",
          "data-arg": i,
          "data-key": `portion${i}`,
          disabled: !view.can.pick || takenBy !== null,
          "aria-label": takenBy ? `Porsi ${i + 1}, diambil ${names.get(takenBy)}` : `Ambil porsi ${i + 1}`,
        },
        el("span", { class: "fan" }, el("i"), el("i"), el("i")),
        el("span", { class: "portion-name" }, takenBy ? (names.get(takenBy) ?? "") : ""),
      ),
    ),
  );
}

function outcomeClass(seat: SeatView): string {
  if (seat.delta === null) return "";
  if (seat.multiplier !== null) return seat.multiplier > 0 ? " win" : " lose";
  return seat.delta > 0 ? " win" : seat.delta < 0 ? " lose" : "";
}

function tile(seat: SeatView, view: RoomView): HTMLElement {
  const isTurn = seat.id === view.turnId;
  const canRefill =
    view.phase === "selesai" && view.you === view.seats[0]!.id && seat.role === "pemain" && seat.coins === 0 && seat.connected;

  let state = "";
  if (!seat.inRound) state = seat.coins === 0 ? "koin habis" : "ikut ronde depan";
  else if (view.phase === "pilih" && seat.role === "bandar") state = "dapat porsi terakhir";
  else if (view.phase === "giliran") state = isTurn ? "sedang main" : seat.done ? "sudah" : "";

  const value = seat.result ? resultLabel(seat.result) : seat.cards ? String(handTotal(seat.cards)) : "";
  return el(
    "article",
    { class: `tile ${seat.role}${isTurn ? " turn" : ""}${outcomeClass(seat)}`, "data-key": seat.id },
    el(
      "div",
      { class: "tile-head" },
      el("b", { class: "tile-name" }, seat.name),
      seat.role === "bandar" && el("span", { class: "badge" }, "Bandar"),
      value && el("span", { class: `tile-total${seat.result ? ` ${seat.result.kind}` : ""}` }, value),
    ),
    miniRow(seat.cards, seat.cardCount),
    el(
      "div",
      { class: "tile-foot" },
      el("span", { class: seat.connected ? "num" : "gone" }, seat.connected ? coins(seat.coins) : "terputus"),
      canRefill
        ? button("refill", "Isi modal", "btn small", { "data-arg": seat.id })
        : seat.delta !== null
          ? el("span", { class: "delta" }, signedCoins(seat.delta))
          : state && el("span", {}, state),
    ),
  );
}

// ---------- Tangan sendiri ----------

function dock(view: RoomView, you: SeatView): HTMLElement {
  const cards = you.cards ?? [];
  const total = handTotal(cards);
  return el(
    "section",
    { class: `dock${outcomeClass(you)}` },
    el(
      "div",
      { class: "dock-head" },
      el(
        "div",
        { class: `total${total > TARGET ? " over" : ""}` },
        cards.length > 0 && el("b", {}, total),
        el("span", {}, cards.length > 0 ? handNote(view, you, total) : ""),
      ),
      el(
        "div",
        { class: "purse" },
        el("b", {}, coins(you.coins)),
        el("span", {}, you.role === "bandar" ? "koin bandar" : "koin kamu"),
      ),
    ),
    cards.length > 0 && handRow(cards),
    el("div", { class: "dock-actions" }, ...dockActions(view, you)),
  );
}

function handNote(view: RoomView, you: SeatView, total: number): string {
  const cards = you.cards!;
  if (you.result?.kind === "murni" || (cards.length === MAX_CARDS && total <= TARGET && !cards.some(isRaja))) return "murni";
  if (total > TARGET) return "lewat 30";
  if (total === TARGET) return "pas 30";
  const left = MAX_CARDS - cards.length;
  if (view.can.draw && cards.length >= 4 && !cards.some(isRaja)) return `belum ada raja, ${left} kartu lagi murni`;
  return "total kartumu";
}

function dockActions(view: RoomView, you: SeatView): HTMLElement[] {
  const note = (text: string) => [el("p", { class: "note" }, text)];
  const isBandar = you.role === "bandar";

  if (view.can.stand) {
    return view.can.draw
      ? [button("stand", "Sudah", "btn quiet"), button("draw", "Ambil kartu", "btn")]
      : [button("stand", "Sudah", "btn")];
  }
  if (view.can.reveal) return [button("reveal", "Buka kartu", "btn")];

  if (view.phase === "selesai") {
    const summary = you.delta !== null && el("p", { class: "outcome" }, outcomeText(you));
    let next: HTMLElement;
    if (!isBandar) {
      next = el(
        "p",
        { class: "note" },
        you.coins === 0 ? "Koinmu habis. Minta bandar mengisi modalmu." : "Tunggu bandar membagikan kartu lagi.",
      );
    } else if (you.coins === 0) {
      next = button("resetCoins", "Koin bandar habis. Ulang semua modal", "btn");
    } else if (view.can.start) {
      next = button("start", "Bagikan kartu lagi", "btn");
    } else {
      next = el("p", { class: "note" }, "Tidak ada pemain yang siap. Isi modal pemain atau ajak teman lain.");
    }
    return summary ? [summary, next] : [next];
  }

  if (!you.inRound) return note(you.coins === 0 ? "Koinmu habis. Kamu menonton ronde ini." : "Kamu ikut mulai ronde berikutnya.");
  if (view.phase === "pilih") return note(view.can.pick ? "Kartunya baru terlihat setelah kamu pilih." : isBandar ? "Kamu dapat porsi terakhir." : "Ini kartumu. Tunggu yang lain memilih.");
  if (view.phase === "giliran") return note(you.done ? "Kamu sudah. Tunggu yang lain." : "Tunggu giliranmu.");
  if (you.delta !== null) return [el("p", { class: "outcome" }, outcomeText(you))];
  return note("Kartumu dibuka setelah bandar.");
}

function outcomeText(you: SeatView): string {
  const amount = coins(Math.abs(you.delta!));
  if (you.delta! > 0) return `Kamu dapat ${amount} koin`;
  if (you.delta! < 0) return `Kamu bayar ${amount} koin`;
  return you.role === "bandar" ? "Kamu impas ronde ini" : "Tidak ada koin yang pindah";
}
