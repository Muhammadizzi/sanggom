import { MAX_PEOPLE } from "../game/round";
import { CODE_LENGTH, DEFAULT_CONFIG, NAME_MAX, type BotSetup, type ClientMessage } from "../net/protocol";
import { el, svg } from "./dom";
import { coins } from "./format";
import { installButton } from "./install";
import { cardWord } from "./motion";

type Mode = "bot" | "create" | "join";

const NAME_KEY = "sanggom-nama";
const MODE_KEY = "sanggom-mode";
const recall = (key: string) => {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
};
const remember = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Mode privat: pilihan tidak diingat, game tetap jalan.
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

/** Dua atau tiga pilihan berdampingan. */
function segmented<T extends string>(
  name: string,
  legend: string,
  options: [T, string][],
  selected: T,
  onChange: (value: T) => void,
): HTMLElement {
  return el(
    "fieldset",
    { class: `choice n${options.length}` },
    el("legend", { class: "sr" }, legend),
    options.flatMap(([value, label]) => {
      const id = `${name}-${value}`;
      const radio = el("input", { type: "radio", name, id, checked: value === selected });
      radio.addEventListener("change", () => onChange(value));
      return [radio, el("label", { for: id }, label)];
    }),
  );
}

/** Pengaturan lawan bot: peran kamu dan jumlah bot. */
function botPanel(): { panel: HTMLElement; read: () => BotSetup } {
  const setup: BotSetup = { count: 3, role: "pemain" };
  const max = MAX_PEOPLE - 1;
  const number = el("output", { class: "count" });
  const hint = el("p", { class: "hint", "aria-live": "polite" });
  const less = el("button", { class: "step", type: "button", "aria-label": "Kurangi bot" }, "−");
  const more = el("button", { class: "step", type: "button", "aria-label": "Tambah bot" }, "+");
  const show = () => {
    number.textContent = String(setup.count);
    less.toggleAttribute("disabled", setup.count <= 1);
    more.toggleAttribute("disabled", setup.count >= max);
    if (setup.role === "bandar") hint.textContent = "Kamu bandarnya. Semua bot melawan kamu.";
    else if (setup.count === 1) hint.textContent = "Kamu sendirian melawan bandar bot.";
    else hint.textContent = `Satu bot jadi bandar, ${setup.count - 1} lainnya satu tim denganmu.`;
  };
  const step = (by: number) => () => {
    setup.count = Math.min(max, Math.max(1, setup.count + by));
    show();
  };
  less.addEventListener("click", step(-1));
  more.addEventListener("click", step(1));
  show();

  const role = segmented<BotSetup["role"]>("role", "Kamu jadi apa?", [["pemain", "Pemain"], ["bandar", "Bandar"]], setup.role, (r) => {
    setup.role = r;
    show();
  });
  const panel = el(
    "div",
    { class: "panel" },
    el("div", { class: "field coin" }, el("span", {}, "Kamu jadi"), role),
    el("div", { class: "field coin" }, el("span", {}, "Jumlah bot"), el("div", { class: "stepper" }, less, number, more)),
    hint,
  );
  return { panel, read: () => ({ ...setup }) };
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
    value: recall(NAME_KEY),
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

  const bots = botPanel();
  const panels: Record<Mode, HTMLElement> = {
    bot: bots.panel,
    create: el("div", { class: "panel" }, x1.row, bandar.row, pemain.row, payouts),
    join: el("div", { class: "panel" }, el("div", { class: "field" }, el("label", { for: "code" }, "Kode room"), code)),
  };
  const submit = el("button", { class: "btn wide", type: "submit" });
  const labels: Record<Mode, string> = { bot: "Mulai main", create: "Buat room", join: "Masuk room" };

  const last = recall(MODE_KEY);
  let mode: Mode = invitedTo ? "join" : last === "create" || last === "join" ? last : "bot";
  const setMode = (next: Mode) => {
    mode = next;
    for (const [key, panel] of Object.entries(panels)) panel.hidden = key !== mode;
    submit.textContent = labels[mode];
  };
  setMode(mode);

  const form = el(
    "form",
    { class: "home-form", novalidate: true },
    el("div", { class: "field" }, el("label", { for: "name" }, "Nama"), name),
    segmented<Mode>("mode", "Mau main apa?", [["bot", "Lawan bot"], ["create", "Buat room"], ["join", "Masuk room"]], mode, setMode),
    Object.values(panels),
    submit,
  );
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    remember(NAME_KEY, name.value.trim());
    if (!invitedTo) remember(MODE_KEY, mode);
    (document.activeElement as HTMLElement | null)?.blur();
    switch (mode) {
      case "bot":
        // Main sendirian tidak perlu repot isi nama.
        return onEnter({ t: "create", name: name.value.trim() || "Aku", config: DEFAULT_CONFIG, bots: bots.read() });
      case "create":
        return onEnter({
          t: "create",
          name: name.value,
          config: { x1: digits(x1.input), bandarCoins: digits(bandar.input), pemainCoins: digits(pemain.input) },
        });
      case "join":
        return onEnter({ t: "join", code: code.value, name: name.value });
    }
  });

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
