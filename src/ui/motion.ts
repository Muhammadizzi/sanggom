import { el } from "./dom";
import type { RoomView } from "../net/protocol";
import type { GameEvent } from "./events";
import { coins } from "./format";

/** Animasi yang menunjukkan dari mana kartu dan koin datang. Tidak ada informasi yang hanya ada di animasi. */

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const CARDS = ".hand-slot, .mini-slot, .portion";
const EASE = "cubic-bezier(.2,.8,.25,1)";

/** Dipanggil sebelum layar digambar ulang, untuk tahu mana yang sudah ada. */
export function rememberCards(root: HTMLElement): Set<Element> {
  return new Set(root.querySelectorAll(`${CARDS}, .seat`));
}

const center = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

export function animateCards(root: HTMLElement, known: Set<Element>, events: readonly GameEvent[]): void {
  if (calm()) return;
  const source = root.querySelector(".pile") ?? root.querySelector(".portions");
  if (!source) return;
  const from = center(source.getBoundingClientRect());
  const opened = events.some((e) => e.t === "buka");
  const youPicked = root.querySelector(".portion.yours .fan");
  const handFrom = youPicked ? center(youPicked.getBoundingClientRect()) : from;

  let handIndex = 0;
  let portionIndex = 0;
  const openIndex = new Map<Element, number>();
  for (const node of root.querySelectorAll<HTMLElement>(CARDS)) {
    if (known.has(node)) continue;
    const to = center(node.getBoundingClientRect());

    if (node.matches(".portion")) {
      node.animate(
        [
          { transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) rotate(-200deg) scale(.5)`, opacity: 0 },
          { opacity: 1, offset: 0.3 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 460, delay: 120 + portionIndex++ * 90, easing: EASE, fill: "backwards" },
      );
    } else if (node.matches(".hand-slot")) {
      dealToHand(node, handFrom.x - to.x, handFrom.y - to.y, handIndex++ * 85);
    } else {
      // Kursi yang baru digambar (pindah fase) tidak perlu menerbangkan semua kartunya.
      const tile = node.closest(".seat");
      if (!tile || !known.has(tile)) continue;
      if (opened) {
        const i = openIndex.get(tile) ?? 0;
        openIndex.set(tile, i + 1);
        node.animate([{ transform: "rotateY(90deg)" }, { transform: "none" }], {
          duration: 240,
          delay: i * 70,
          easing: "ease-out",
          fill: "backwards",
        });
      } else {
        node.animate(
          [{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) rotate(-14deg) scale(1.3)` }, { transform: "none" }],
          { duration: 380, easing: EASE },
        );
      }
    }
  }
}

/** Cahaya lampu bergeser ke orang yang sedang main. */
export function moveLight(root: HTMLElement, view: RoomView): void {
  const light = root.querySelector<HTMLElement>(".light");
  const felt = light?.closest(".felt");
  if (!light || !felt) return;
  const opened = view.phase === "buka" ? view.seats.filter((s) => s.result).at(-1)?.id : undefined;
  const target = view.turnId ?? opened;
  const area = felt.getBoundingClientRect();
  let x = area.width / 2;
  let y = area.height * 0.42;
  if (target === view.you) {
    y = area.height;
  } else if (target) {
    const seat = root.querySelector(`.seat[data-key="${CSS.escape(target)}"]`)?.getBoundingClientRect();
    if (seat) {
      x = seat.left + seat.width / 2 - area.left;
      y = seat.top + seat.height / 2 - area.top;
    }
  }
  light.style.transform = `translate(${x}px, ${y}px) scale(${target ? 1 : 1.5})`;
}

/** Angka koin berjalan ke nilai barunya. */
export function rollCoins(root: HTMLElement, before: ReadonlyMap<string, number>): void {
  if (calm()) return;
  for (const node of root.querySelectorAll<HTMLElement>("[data-coins]")) {
    const id = node.closest("[data-purse]")!.getAttribute("data-purse")!;
    const to = Number(node.dataset.coins);
    const from = before.get(id);
    if (from === undefined || from === to) continue;
    const start = performance.now();
    const step = (now: number) => {
      // Digambar ulang dengan nilai yang lebih baru: biarkan yang baru yang jalan.
      if (!node.isConnected || Number(node.dataset.coins) !== to) return;
      const k = Math.min(1, (now - start) / 700);
      node.textContent = coins(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}

/** Kartu terbang tertutup dari tumpukan, lalu terbalik di tangan. */
function dealToHand(slot: HTMLElement, dx: number, dy: number, delay: number): void {
  const card = slot.querySelector<HTMLElement>(".card");
  if (!card) return;
  const timing = { duration: 460, delay, fill: "backwards" } as const;
  slot.animate([{ transform: `translate(${dx}px, ${dy}px) rotate(-10deg) scale(.55)` }, { transform: "none", offset: 0.7 }, { transform: "none" }], {
    ...timing,
    easing: EASE,
  });
  card.animate(
    [{ transform: "none" }, { transform: "none", offset: 0.45 }, { transform: "rotateY(90deg)", offset: 0.72 }, { transform: "none" }],
    timing,
  );
  card.animate([{ opacity: 1 }, { opacity: 1, offset: 0.72 }, { opacity: 0, offset: 0.7201 }, { opacity: 0 }], {
    ...timing,
    pseudoElement: "::after",
  });
}

function layer(): HTMLElement {
  return (
    document.querySelector<HTMLElement>(".fx") ??
    document.body.appendChild(el("div", { class: "fx", "aria-hidden": "true" }))
  );
}

/** Koin pindah dari yang bayar ke yang menang. */
export function flyCoins(root: HTMLElement, from: string, to: string): void {
  if (calm()) return;
  const place = (id: string) => root.querySelector(`[data-purse="${CSS.escape(id)}"]`)?.getBoundingClientRect();
  const a = place(from);
  const b = place(to);
  if (!a || !b) return;
  const start = center(a);
  const end = center(b);
  for (let i = 0; i < 7; i++) {
    const coin = el("i", { class: "fx-coin" });
    layer().append(coin);
    const bend = (i - 3) * 13;
    coin
      .animate(
        [
          { transform: `translate(${start.x}px, ${start.y}px) scale(.5)`, opacity: 0 },
          { opacity: 1, offset: 0.15 },
          { transform: `translate(${(start.x + end.x) / 2 + bend}px, ${(start.y + end.y) / 2 - 34 + Math.abs(bend) / 2}px) scale(1.1)`, offset: 0.5 },
          { opacity: 1, offset: 0.88 },
          { transform: `translate(${end.x}px, ${end.y}px) scale(.6)`, opacity: 0 },
        ],
        { duration: 620, delay: 120 + i * 48, easing: "ease-in-out", fill: "both" },
      )
      .finished.then(
        () => coin.remove(),
        () => coin.remove(),
      );
  }
}

/** Tulisan yang disusun dari kartu, dipakai untuk judul dan perayaan. */
export function cardWord(text: string): HTMLElement[] {
  const middle = (text.length - 1) / 2;
  return [...text].map((letter, i) =>
    el("span", { class: i % 2 ? "ink" : "red", style: `--i:${i - middle}`, "aria-hidden": "true" }, letter),
  );
}

export function celebrate(word: string, caption: string, big: boolean): void {
  document.querySelector(".fx-banner")?.remove();
  const banner = el(
    "div",
    { class: `fx-banner${big ? " big" : ""}` },
    el("div", { class: "title" }, cardWord(word)),
    el("p", {}, caption),
  );
  layer().append(banner);
  setTimeout(() => banner.remove(), big ? 2500 : 1900);
  if (!big || calm()) return;

  for (let i = 0; i < 34; i++) {
    const strip = el("i", { class: `fx-strip s${i % 3}` });
    layer().append(strip);
    const x = Math.random() * innerWidth;
    const spin = (Math.random() - 0.5) * 900;
    strip
      .animate(
        [
          { transform: `translate(${x}px, -30px) rotate(0)` },
          { transform: `translate(${x + (Math.random() - 0.5) * 140}px, ${innerHeight + 30}px) rotate(${spin}deg)` },
        ],
        { duration: 1500 + Math.random() * 900, delay: Math.random() * 450, easing: "cubic-bezier(.3,.2,.7,1)", fill: "both" },
      )
      .finished.then(
        () => strip.remove(),
        () => strip.remove(),
      );
  }
}
