import { cardToString, isRedSuit, rankLabel } from "../core/card";
import type { Card, Suit } from "../core/types";
import { isRaja } from "../game/hand";
import { el, icon } from "./dom";

const SUIT_PATH: Record<Suit, string> = {
  hearts: "M12 21.5C5 16 2 12.3 2 8.2A5.2 5.2 0 0 1 12 6a5.2 5.2 0 0 1 10 2.2c0 4.1-3 7.8-10 13.3z",
  diamonds: "M12 1.5 20 12l-8 10.5L4 12z",
  spades:
    "M12 1.5c5 5 9 8 9 12a4.6 4.6 0 0 1-8 3c.2 2.3 1 4 2.6 5.5H8.4C10 20.5 10.8 18.8 11 16.5a4.6 4.6 0 0 1-8-3c0-4 4-7 9-12z",
  clubs:
    "M12 1.5a4.7 4.7 0 0 1 4 7.1 4.7 4.7 0 1 1-3 7.9c.2 2.3 1 4 2.6 5.5H8.4c1.6-1.5 2.4-3.2 2.6-5.5a4.7 4.7 0 1 1-3-7.9 4.7 4.7 0 0 1 4-7.1z",
};
const CROWN_PATH = "M2 6.5l5 4L12 3l5 7.5 5-4L20 17H4zM4 18.5h16V21H4z";

/** Kartu besar di tangan sendiri. */
export function bigCard(card: Card): HTMLElement {
  return el(
    "div",
    { class: `card ${isRedSuit(card.suit) ? "red" : "ink"}`, role: "img", "aria-label": cardToString(card) },
    el("span", { class: "card-corner" }, el("b", {}, rankLabel(card.rank)), icon(SUIT_PATH[card.suit], "suit")),
    icon(isRaja(card) ? CROWN_PATH : SUIT_PATH[card.suit], "card-middle"),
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
      Array.from({ length: count }, (_, i) => el("span", { class: "mini back", "data-key": `back${i}` })),
    );
  }
  return el(
    "div",
    { class: "minis" },
    cards.map((c) =>
      el(
        "span",
        {
          class: `mini ${isRedSuit(c.suit) ? "red" : "ink"}`,
          "data-key": cardToString(c),
          role: "img",
          "aria-label": cardToString(c),
        },
        rankLabel(c.rank),
        icon(SUIT_PATH[c.suit], "suit"),
      ),
    ),
  );
}
