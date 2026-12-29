import { CODE_LENGTH, DEFAULT_CONFIG, NAME_MAX, type ClientMessage } from "../net/protocol";
import { el, svg } from "./dom";
import { coins } from "./format";
import { installButton } from "./install";
import { cardWord } from "./motion";

const NAME_KEY = "sanggom-nama";
const savedName = () => {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
};

const digits = (input: HTMLInputElement) => Number(input.value.replace(/\D/g, "").slice(0, 9));

function coinField(id: string, label: string, value: number): { row: HTMLElement; input: HTMLInputElement } {
  const input = el("input", {
    id,
    inputmode: "numeric",
    autocomplete: "off",
    value: coins(value),
  }) as HTMLInputElement;
  input.addEventListener("input", () => {
    input.value = input.value.trim() === "" ? "" : coins(digits(input));
  });
  return { row: el("div", { class: "field coin" }, el("label", { for: id }, label), input), input };
}

/** Judul: tujuh huruf sebagai tujuh kartu, jumlah kartu maksimal di tangan. */
export function titleHand(): HTMLElement {
  return el("h1", { class: "title", "aria-label": "SANGGOM" }, cardWord("SANGGOM"));
}

/** Lampu gantung pos ronda di atas judul. */
function hero(line: string, status = false): HTMLElement {
  return el(
    "div",
    { class: "hero" },
    svg(
      '<svg viewBox="0 0 60 92" class="lamp" aria-hidden="true"><path d="M30 0v46" stroke="#5a6fa8" stroke-width="2.5"/><path d="M8 62c0-13 10-19 22-19s22 6 22 19z" fill="#d81b68"/><path d="M8 62h44v4H8z" fill="#8d0e42"/><circle cx="30" cy="70" r="9" fill="#ffe9a3"/><circle cx="30" cy="70" r="5" fill="#fff"/></svg>',
    ),
    titleHand(),
    el("p", status ? { role: "status" } : {}, line),
  );
}

interface HomeOptions {
  invitedTo: string | null;
  lastRoom: string | null;
  onEnter(message: Extract<ClientMessage, { t: "create" | "join" }>): void;
  onRejoin(): void;
}

export function renderHome({ invitedTo, lastRoom, onEnter, onRejoin }: HomeOptions): HTMLElement {
  const name = el("input", {
    id: "name",
    maxlength: NAME_MAX,
    autocomplete: "nickname",
    placeholder: "Nama kamu",
    value: savedName(),
  }) as HTMLInputElement;
  const code = el("input", {
    id: "code",
    class: "code-input",
    maxlength: CODE_LENGTH,
    autocomplete: "off",
    autocapitalize: "characters",
    spellcheck: "false",
    placeholder: "ABCD",
    value: invitedTo ?? "",
  }) as HTMLInputElement;

  const x1 = coinField("x1", "Nilai x1", DEFAULT_CONFIG.x1);
  const bandar = coinField("bandar-coins", "Koin awal bandar", DEFAULT_CONFIG.bandarCoins);
  const pemain = coinField("pemain-coins", "Koin awal pemain", DEFAULT_CONFIG.pemainCoins);
  const payouts = el("p", { class: "hint" });
  const showPayouts = () => {
    const n = digits(x1.input);
    payouts.textContent = `Pas 30 dibayar ${coins(n * 2)}, murni ${coins(n * 3)}.`;
  };
  x1.input.addEventListener("input", showPayouts);
  showPayouts();

  const joinPanel = el("div", { class: "panel" }, el("div", { class: "field" }, el("label", { for: "code" }, "Kode room"), code));
  const createPanel = el("div", { class: "panel" }, x1.row, bandar.row, pemain.row, payouts);
  const submit = el("button", { class: "btn wide", type: "submit" });

  let mode: "join" | "create" = invitedTo ? "join" : "create";
  const setMode = (next: typeof mode) => {
    mode = next;
    joinPanel.hidden = mode !== "join";
    createPanel.hidden = mode !== "create";
    submit.textContent = mode === "join" ? "Masuk room" : "Buat room";
  };
  const choice = (value: typeof mode, label: string) => {
    const radio = el("input", { type: "radio", name: "mode", id: `mode-${value}`, checked: mode === value });
    radio.addEventListener("change", () => setMode(value));
    return [radio, el("label", { for: `mode-${value}` }, label)];
  };

  const form = el(
    "form",
    { class: "home-form", novalidate: true },
    el("div", { class: "field" }, el("label", { for: "name" }, "Nama"), name),
    el(
      "fieldset",
      { class: "choice" },
      el("legend", { class: "sr" }, "Mau apa?"),
      choice("create", "Jadi bandar"),
      choice("join", "Jadi pemain"),
    ),
    createPanel,
    joinPanel,
    submit,
  );
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    try {
      localStorage.setItem(NAME_KEY, name.value.trim());
    } catch {
      // Mode privat: nama tidak diingat, game tetap jalan.
    }
    (document.activeElement as HTMLElement | null)?.blur();
    if (mode === "join") onEnter({ t: "join", code: code.value, name: name.value });
    else {
      onEnter({
        t: "create",
        name: name.value,
        config: { x1: digits(x1.input), bandarCoins: digits(bandar.input), pemainCoins: digits(pemain.input) },
      });
    }
  });
  setMode(mode);

  let rejoin: HTMLElement | null = null;
  if (lastRoom && lastRoom !== invitedTo) {
    rejoin = el("button", { class: "btn quiet wide", type: "button" }, `Kembali ke room ${lastRoom}`);
    rejoin.addEventListener("click", onRejoin);
  }

  return el(
    "main",
    { class: "home" },
    hero("Kumpulkan kartu sampai 30, jangan lewat. Kalahkan bandarnya."),
    el(
      "div",
      { class: "home-body" },
      rejoin,
      form,
      el(
        "div",
        { class: "home-links" },
        el("button", { class: "link", type: "button", "data-act": "rules" }, "Baca aturan main"),
        installButton(),
      ),
      el("p", { class: "hint" }, "Ini permainan kartu santai, bukan judi. Koin hanya untuk skor: tidak bisa dibeli atau diuangkan."),
    ),
  );
}

/** Layar singkat saat halaman dimuat ulang dan kursi lama sedang disambungkan lagi. */
export function renderResuming(code: string): HTMLElement {
  return el(
    "main",
    { class: "home" },
    hero(`Menyambung ke room ${code}…`, true),
    el("div", { class: "home-body" }, el("button", { class: "link", type: "button", "data-act": "forget" }, "Batal, kembali ke awal")),
  );
}
