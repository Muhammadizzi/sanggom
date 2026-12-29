import { cardToString, isRedSuit, rankLabel } from "../core/card";
import type { Card, Suit } from "../core/types";
import { el, icon, svg } from "./dom";

const SUIT_PATH: Record<Suit, string> = {
  hearts: "M12 21.5C5 16 2 12.3 2 8.2A5.2 5.2 0 0 1 12 6a5.2 5.2 0 0 1 10 2.2c0 4.1-3 7.8-10 13.3z",
  diamonds: "M12 1.5 20 12l-8 10.5L4 12z",
  spades:
    "M12 1.5c5 5 9 8 9 12a4.6 4.6 0 0 1-8 3c.2 2.3 1 4 2.6 5.5H8.4C10 20.5 10.8 18.8 11 16.5a4.6 4.6 0 0 1-8-3c0-4 4-7 9-12z",
  clubs:
    "M12 1.5a4.7 4.7 0 0 1 4 7.1 4.7 4.7 0 1 1-3 7.9c.2 2.3 1 4 2.6 5.5H8.4c1.6-1.5 2.4-3.2 2.6-5.5a4.7 4.7 0 1 1-3-7.9 4.7 4.7 0 0 1 4-7.1z",
};

// ---------- Gambar tengah kartu, bidang 48 x 96 ----------

const L = 10;
const C = 24;
const R = 38;
const rows = (xs: number[], ys: number[]) => ys.flatMap((y) => xs.map((x): [number, number] => [x, y]));

/** Susunan lambang seperti kartu remi biasa. */
const PIPS: Record<number, [number, number][]> = {
  2: rows([C], [13, 83]),
  3: rows([C], [13, 48, 83]),
  4: rows([L, R], [13, 83]),
  5: [...rows([L, R], [13, 83]), [C, 48]],
  6: rows([L, R], [13, 48, 83]),
  7: [...rows([L, R], [13, 48, 83]), [C, 30]],
  8: [...rows([L, R], [13, 48, 83]), [C, 30], [C, 66]],
  9: [...rows([L, R], [12, 36, 60, 84]), [C, 48]],
  10: [...rows([L, R], [12, 36, 60, 84]), [C, 24], [C, 72]],
};

const SKIN = "#f4c998";
const GOLD = "#ffcb1f";
const robe = (suit: Suit) =>
  `<path d="M3 96V76c0-11 10-15 21-15s21 4 21 15v20z" fill="currentColor"/><path d="M15 61l9 13 9-13z" fill="${GOLD}"/><path d="${SUIT_PATH[suit]}" transform="translate(16.8 77) scale(.6)" fill="#fff"/>`;
const eyes = `<circle cx="19.5" cy="37" r="1.7" fill="#141b33"/><circle cx="28.5" cy="37" r="1.7" fill="#141b33"/>`;

const RAJA: Record<number, (suit: Suit) => string> = {
  // J: pemuda bertopi bulu
  11: (suit) =>
    `<path d="M9 50V34c0-9 6-14 15-14s15 5 15 14v16z" fill="#8a4b21"/>${robe(suit)}<rect x="13" y="27" width="22" height="29" rx="10" fill="${SKIN}"/>${eyes}<path d="M20 47q4 3 8 0" stroke="#a2452a" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M7 29c1-12 9-17 18-17 8 0 14 5 15 13z" fill="currentColor"/><path d="M7 29l33-4v4L8 33z" fill="${GOLD}"/><path d="M33 15c1-9 7-13 12-12-1 7-4 12-10 15z" fill="${GOLD}"/>`,
  // Q: ratu bertiara
  12: (suit) =>
    `<path d="M6 68V34c0-11 8-16 18-16s18 5 18 16v34z" fill="#2f2230"/>${robe(suit)}<rect x="13" y="26" width="22" height="30" rx="11" fill="${SKIN}"/><path d="M12 33c5-1 9-4 12-8 3 4 7 7 12 8 0-9-5-13-12-13s-12 4-12 13z" fill="#2f2230"/>${eyes}<path d="M21 47.5q3 3.5 6 0-3-2-6 0z" fill="#d9142e"/><path d="M12 21 10 7l8 7 6-10 6 10 8-7-2 14q-12-5-24 0z" fill="${GOLD}"/><circle cx="24" cy="14" r="2" fill="#d81b68"/>`,
  // K: raja berjanggut
  13: (suit) =>
    `<path d="M10 52V32h28v20z" fill="#5a4334"/>${robe(suit)}<rect x="13" y="25" width="22" height="27" rx="9" fill="${SKIN}"/><path d="M12 40c0 18 6 27 12 27s12-9 12-27c-3 5-7 4-12 3-5 1-9 2-12-3z" fill="#5a4334"/><path d="M21 49.5h6" stroke="#fff" stroke-width="2" stroke-linecap="round"/>${eyes}<path d="M10 28 7 6l9 8 8-12 8 12 9-8-3 22z" fill="${GOLD}"/><path d="M10 28h28v-4.5H9.5z" fill="#d81b68"/>`,
};

function middle({ rank, suit }: Card): SVGElement {
  const raja = RAJA[rank];
  let inner: string;
  if (raja) {
    inner = raja(suit);
  } else if (rank === 14) {
    inner = `<path d="${SUIT_PATH[suit]}" transform="translate(1 25) scale(1.920)"/>`;
  } else {
    inner = PIPS[rank]!.map(([x, y]) => {
      const flip = y > 50 ? " rotate(180 12 12)" : "";
      return `<path d="${SUIT_PATH[suit]}" transform="translate(${x - 9} ${y - 9}) scale(.75)${flip}"/>`;
    }).join("");
  }
  return svg(`<svg viewBox="0 0 48 96" class="card-middle" aria-hidden="true">${inner}</svg>`);
}

/** Kartu besar di tangan sendiri. */
export function bigCard(card: Card): HTMLElement {
  return el(
    "div",
    { class: `card ${isRedSuit(card.suit) ? "red" : "ink"}`, role: "img", "aria-label": cardToString(card) },
    el("span", { class: `card-corner${card.rank === 10 ? " ten" : ""}` }, el("b", {}, rankLabel(card.rank)), icon(SUIT_PATH[card.suit], "suit")),
    middle(card),
  );
}

export function handRow(cards: readonly Card[]): HTMLElement {
  return el(
    "div",
    { class: "hand" },
    cards.map((c) => el("div", { class: "hand-slot", "data-key": cardToString(c) }, bigCard(c))),
  );
}

/** Deretan kartu kecil milik orang lain. `cards` null = tertutup, hanya jumlahnya yang terlihat. */
export function miniRow(cards: readonly Card[] | null, count: number): HTMLElement {
  if (!cards) {
    return el(
      "div",
      { class: "minis", role: "img", "aria-label": `${count} kartu tertutup` },
      Array.from({ length: count }, (_, i) =>
        el("span", { class: "mini-slot", "data-key": `back${i}` }, el("span", { class: "mini back" })),
      ),
    );
  }
  return el(
    "div",
    { class: "minis" },
    cards.map((c) =>
      el(
        "span",
        { class: "mini-slot", "data-key": cardToString(c), role: "img", "aria-label": cardToString(c) },
        el(
          "span",
          { class: `mini ${isRedSuit(c.suit) ? "red" : "ink"}` },
          el("b", {}, rankLabel(c.rank)),
          icon(SUIT_PATH[c.suit], "suit"),
        ),
      ),
    ),
  );
}
