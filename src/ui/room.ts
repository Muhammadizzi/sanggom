import { handTotal, isRaja, MAX_CARDS, TARGET } from "../game/hand";
import { MAX_PEOPLE } from "../game/round";
import type { RoomView, SeatView } from "../net/protocol";
import { avatar, moodOf } from "./avatar";
import { handRow, miniRow } from "./cards";
import { el, icon } from "./dom";
import { coins, resultLabel, signedCoins } from "./format";
import { soundSettings } from "./sound";

const SPEAKER = "M3 9v6h4l5 5V4L7 9z";
const SOUND_ON = `${SPEAKER}M15 8.2v1.9a2.5 2.5 0 0 1 0 3.8v1.9a4.3 4.3 0 0 0 0-7.6zM15 4v1.9a6.5 6.5 0 0 1 0 12.2V20a8.4 8.4 0 0 0 0-16z`;
const SOUND_OFF = `${SPEAKER}M22 9.4 20.6 8 18 10.6 15.4 8 14 9.4l2.6 2.6L14 14.6l1.4 1.4 2.6-2.6 2.6 2.6 1.4-1.4-2.6-2.6z`;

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
  const { musik, efek } = soundSettings();
  return el(
    "header",
    { class: "top" },
    el(
      "button",
      { class: "link top-code", type: "button", "data-act": "share", "aria-label": `Bagikan link room ${view.code}` },
      "Room ",
      el("b", {}, view.code),
    ),
    el("span", { class: "top-x1" }, `x1 = ${coins(view.config.x1)}`),
    el(
      "button",
      {
        class: "link sound",
        type: "button",
        "data-act": "sound",
        "aria-label": "Atur suara",
      },
      icon(musik || efek ? SOUND_ON : SOUND_OFF, "speaker"),
    ),
    button("rules", "Aturan", "link"),
    button("leave", "Keluar", "link"),
  );
}

/** Bandar lebih penting daripada tanda bot, jadi hanya satu yang tampil. */
function badge(seat: SeatView): HTMLElement | null {
  if (seat.role === "bandar") return el("span", { class: "badge" }, "Bandar");
  return seat.bot ? el("span", { class: "badge bot" }, "Bot") : null;
}

// ---------- Lobby ----------

function lobby(view: RoomView): HTMLElement[] {
  const isHost = view.host === view.you;
  const empty = Math.max(0, MAX_PEOPLE - view.seats.length);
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
            { "data-key": s.id },
            avatar(s.look, s.connected ? "biasa" : "tidur"),
            badge(s),
            el("b", {}, s.name),
            s.bot && isHost
              ? button("removeBot", "Keluarkan", "link sub", { "data-arg": s.id, "aria-label": `Keluarkan ${s.name}` })
              : el("span", { class: "sub" }, !s.connected ? "Terputus" : s.id === view.you ? "Kamu" : `${coins(s.coins)} koin`),
          ),
        ),
        Array.from({ length: empty }, (_, i) =>
          el(
            "li",
            { class: "empty", "data-key": `kosong${i}` },
            isHost
              ? el("button", { type: "button", "data-act": "addBot" }, el("i", {}, "+"), el("span", { class: "sub" }, "Isi bot"))
              : [el("i"), el("span", { class: "sub" }, "Kosong")],
          ),
        ),
      ),
    ),
    el(
      "section",
      { class: "dock" },
      isHost
        ? button("start", view.can.start ? "Bagikan kartu" : "Tunggu teman, atau isi bot", "btn wide", { disabled: !view.can.start })
        : el("p", { class: "note" }, "Tunggu bandar membagikan kartu."),
    ),
  ];
}

// ---------- Meja ----------

/**
 * Tempat duduk orang lain, searah jarum jam mulai dari sebelah kirimu.
 * Kamu selalu di bawah, jadi giliran benar-benar berputar mengelilingi tikar.
 */
const PLACES: Record<number, string[]> = {
  1: ["top"],
  2: ["lt", "rt"],
  3: ["lt", "top", "rt"],
  4: ["lb", "lt", "rt", "rb"],
  5: ["lb", "lt", "top", "rt", "rb"],
};

function around(view: RoomView): { seat: SeatView; place: string }[] {
  const you = view.seats.findIndex((s) => s.id === view.you);
  let others = [...view.seats.slice(you + 1), ...view.seats.slice(0, you)];
  // Kursi orang yang keluar masih tampil sampai ronde selesai, jadi bisa sesaat lebih dari lima.
  if (others.length > 5) others = others.filter((s) => s.inRound).slice(0, 5);
  return others.map((seat, i) => ({ seat, place: PLACES[others.length]![i]! }));
}

function table(view: RoomView): HTMLElement[] {
  const you = view.seats.find((s) => s.id === view.you)!;
  return [
    el(
      "section",
      { class: "felt" },
      el("div", { class: "glow", "aria-hidden": "true" }, el("div", { class: "light", "data-live": true })),
      view.phase === "pilih"
        ? portions(view)
        : el("div", { class: "ring" }, around(view).map(({ seat, place }) => seatTile(seat, view, place)), pile(view)),
      statusStrip(view, you),
    ),
    dock(view, you),
  ];
}

function pile(view: RoomView): HTMLElement {
  return el(
    "div",
    { class: "middle", "data-key": "middle" },
    el(
      "button",
      {
        class: `pile${view.can.draw ? " ready" : ""}`,
        type: "button",
        "data-act": "draw",
        disabled: !view.can.draw,
        "aria-label": view.can.draw ? "Ambil kartu dari tumpukan" : `Sisa tumpukan ${view.pileCount} kartu`,
      },
      el("b", {}, view.pileCount),
    ),
  );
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
    { class: `status${isYours(view, you) ? " yours" : ""}${view.phase === "selesai" ? " idle" : ""}` },
    el("p", { "aria-live": "polite" }, statusText(view, you)),
    timed && el("span", { class: "seconds", "data-key": "seconds", "data-timer-text": true }),
    timed &&
      el("div", { class: "timer", "data-key": `timer-${view.phase}` }, el("i", { "data-timer-bar": true, "data-live": true })),
  );
}

const isYours = (view: RoomView, you: SeatView) => view.turnId === you.id || view.can.pick || view.can.reveal;

function portions(view: RoomView): HTMLElement {
  const owners = new Map(view.seats.map((s) => [s.id, s]));
  return el(
    "div",
    { class: "portions" },
    view.portions.map((takenBy, i) => {
      const owner = takenBy ? owners.get(takenBy) : undefined;
      const name = owner && (owner.id === view.you ? "Kamu" : owner.name);
      return el(
        "button",
        {
          class: `portion${owner ? " taken" : ""}${takenBy === view.you ? " yours" : ""}`,
          type: "button",
          "data-act": "pick",
          "data-arg": i,
          "data-key": `portion${i}`,
          disabled: !view.can.pick || takenBy !== null,
          "aria-label": owner ? `Porsi ${i + 1}, diambil ${name}` : `Ambil porsi ${i + 1}`,
        },
        el("span", { class: "fan" }, el("i"), el("i"), el("i")),
        owner && el("span", { class: "owner", "data-key": "owner" }, avatar(owner.look, "santai")),
        el("span", { class: "portion-name" }, name ?? ""),
      );
    }),
  );
}

function outcomeClass(seat: SeatView): string {
  if (seat.delta === null) return "";
  if (seat.multiplier !== null) return seat.multiplier > 0 ? " win" : " lose";
  return seat.delta > 0 ? " win" : seat.delta < 0 ? " lose" : "";
}

function seatTile(seat: SeatView, view: RoomView, place: string): HTMLElement {
  const isTurn = seat.id === view.turnId;
  const canRefill =
    view.phase === "selesai" && view.host === view.you && seat.role === "pemain" && !seat.bot && seat.coins === 0 && seat.connected;

  let state = "";
  if (!seat.connected) state = "terputus";
  else if (!seat.inRound) state = seat.coins === 0 ? "koin habis" : "ikut ronde depan";
  else if (view.phase === "giliran") state = isTurn ? "sedang main" : seat.done ? "sudah" : "menunggu";

  return el(
    "article",
    { class: `seat at-${place}${isTurn ? " turn" : ""}${outcomeClass(seat)}`, "data-key": seat.id },
    el(
      "div",
      { class: "seat-who" },
      el(
        "div",
        { class: "seat-face" },
        avatar(seat.look, moodOf(seat, view)),
        badge(seat),
      ),
      el(
        "div",
        { class: "seat-id" },
        el("b", {}, seat.name),
        el("span", { class: "num", "data-purse": seat.id, "data-coins": seat.coins }, coins(seat.coins)),
      ),
      seat.cards && !seat.result && el("span", { class: "seat-total" }, handTotal(seat.cards)),
    ),
    miniRow(seat.cards, seat.cardCount),
    el(
      "div",
      { class: "seat-note" },
      seat.result && el("span", { class: `result ${seat.result.kind}`, "data-key": "result" }, resultLabel(seat.result)),
      canRefill
        ? button("refill", "Isi koin", "btn small", { "data-arg": seat.id, "data-key": "refill" })
        : seat.delta !== null && el("span", { class: "delta", "data-key": "delta" }, seat.delta === 0 ? "impas" : signedCoins(seat.delta)),
      state && !canRefill && el("span", { class: seat.connected ? "" : "gone", "data-key": "state" }, state),
    ),
  );
}

// ---------- Tangan sendiri ----------

function dock(view: RoomView, you: SeatView): HTMLElement {
  const cards = you.cards ?? [];
  const total = handTotal(cards);
  return el(
    "section",
    { class: `dock${outcomeClass(you)}${isYours(view, you) ? " turn" : ""}` },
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
        { class: "purse", "data-purse": you.id },
        el("b", { "data-coins": you.coins }, coins(you.coins)),
        el("span", {}, you.role === "bandar" ? "koin bandar" : "koin kamu"),
      ),
      avatar(you.look, moodOf(you, view)),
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
  if (view.can.draw && cards.length >= 4 && !cards.some(isRaja)) return `${left} kartu lagi murni`;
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
    const next = afterRound(view, you);
    return summary ? [summary, next] : [next];
  }

  if (!you.inRound) return note(you.coins === 0 ? "Koinmu habis. Kamu menonton ronde ini." : "Kamu ikut mulai ronde berikutnya.");
  if (view.phase === "pilih") return note(view.can.pick ? "Kartunya baru terlihat setelah kamu pilih." : isBandar ? "Kamu dapat porsi terakhir." : "Ini kartumu. Tunggu yang lain memilih.");
  if (view.phase === "giliran") return note(you.done ? "Kamu sudah. Tunggu yang lain." : "Tunggu giliranmu.");
  if (you.delta !== null) return [el("p", { class: "outcome" }, outcomeText(you))];
  return note("Kartumu dibuka setelah bandar.");
}

/** Yang bisa dilakukan setelah ronde selesai. Pembuat room yang memulai ronde berikutnya. */
function afterRound(view: RoomView, you: SeatView): HTMLElement {
  const note = (text: string) => el("p", { class: "note" }, text);
  const bandar = view.seats[0]!;
  if (view.host !== view.you) {
    const host = view.host === bandar.id ? "bandar" : (view.seats.find((s) => s.id === view.host)?.name ?? "pembuat room");
    return note(you.coins === 0 ? `Koinmu habis. Minta ${host} mengisinya lagi.` : `Tunggu ${host} membagikan kartu lagi.`);
  }
  if (bandar.coins === 0) {
    return button("resetCoins", you === bandar ? "Koinmu habis. Ulang semua koin" : "Bandar bangkrut! Main lagi dari awal", "btn");
  }
  if (you.coins === 0) return button("refill", "Koinmu habis. Isi lagi", "btn", { "data-arg": you.id });
  if (view.can.start) return button("start", you === bandar ? "Bagikan kartu lagi" : "Main lagi", "btn");
  if (view.seats.length < MAX_PEOPLE) return button("addBot", "Tidak ada lawan. Isi bot", "btn");
  return note("Tidak ada pemain yang siap. Isi koin pemain dulu.");
}

function outcomeText(you: SeatView): string {
  const amount = coins(Math.abs(you.delta!));
  if (you.delta! > 0) return `Kamu dapat ${amount} koin`;
  if (you.delta! < 0) return `Kamu bayar ${amount} koin`;
  return you.role === "bandar" ? "Kamu impas ronde ini" : "Tidak ada koin yang pindah";
}
