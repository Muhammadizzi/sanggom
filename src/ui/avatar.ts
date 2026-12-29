import type { RoomView, SeatView } from "../net/protocol";
import { svg } from "./dom";

/** Karakter hewan yang mewakili tiap orang. Ekspresinya tidak pernah membocorkan kartu yang belum dibuka. */

export type Mood = "biasa" | "mikir" | "santai" | "senang" | "sedih" | "heboh" | "tidur";

interface Animal {
  bg: string;
  /** Digambar di belakang mata: telinga, kepala, dan ciri khasnya. */
  body: string;
  eyes: [lx: number, rx: number, y: number];
  eyeColor?: string;
  /** null = punya paruh atau belalai, jadi tidak perlu mulut. */
  mouthY: number | null;
}

const ANIMALS: Animal[] = [
  {
    // Kucing
    bg: "#8fd6b4",
    body: `<path d="M12 31 14 8l16 11zM52 31 50 8 34 19z" fill="#e27f22"/><path d="M16 23l1-9 7 6zM48 23l-1-9-7 6z" fill="#ffd9c2"/><ellipse cx="32" cy="37" rx="22" ry="19" fill="#f8a545"/><path d="M27 18h3v8h-3zM34 18h3v8h-3z" fill="#c96a17"/><ellipse cx="32" cy="45" rx="10" ry="7" fill="#ffe9cc"/><path d="M29 40h6l-3 3.5z" fill="#7a3b12"/><path d="M8 42l10 1M9 48l9-2M56 42l-10 1M55 48l-9-2" stroke="#7a3b12" stroke-width="1.3" stroke-linecap="round"/>`,
    eyes: [23, 41, 35],
    mouthY: 46,
  },
  {
    // Kodok
    bg: "#f7b6cf",
    body: `<circle cx="19" cy="22" r="10" fill="#4fae43"/><circle cx="45" cy="22" r="10" fill="#4fae43"/><ellipse cx="32" cy="40" rx="24" ry="18" fill="#5fc152"/><ellipse cx="32" cy="50" rx="15" ry="7" fill="#c9efac"/><circle cx="19" cy="21" r="7" fill="#fff"/><circle cx="45" cy="21" r="7" fill="#fff"/><circle cx="14" cy="41" r="3.5" fill="#f58fa8"/><circle cx="50" cy="41" r="3.5" fill="#f58fa8"/>`,
    eyes: [19, 45, 21],
    mouthY: 42,
  },
  {
    // Ayam
    bg: "#f0703f",
    body: `<path d="M20 20c-2-9 6-12 9-5 1-8 9-8 9 0 5-4 10 2 5 8z" fill="#d9142e"/><circle cx="32" cy="37" r="20" fill="#fff8ea"/><path d="M28 50c-3 8 4 10 4 4 0 6 7 4 4-4z" fill="#d9142e"/><path d="M23 41h18l-9 10z" fill="#ffb21f"/><path d="M23 41h18l-2 2.3H25z" fill="#d98a06"/>`,
    eyes: [23, 41, 34],
    mouthY: null,
  },
  {
    // Gajah
    bg: "#ffe08a",
    body: `<ellipse cx="11" cy="33" rx="11" ry="14" fill="#7f97c4"/><ellipse cx="53" cy="33" rx="11" ry="14" fill="#7f97c4"/><ellipse cx="11" cy="34" rx="6" ry="9" fill="#f3b9c8"/><ellipse cx="53" cy="34" rx="6" ry="9" fill="#f3b9c8"/><ellipse cx="32" cy="33" rx="20" ry="20" fill="#a3b9e0"/><path d="M25 38c0 12 1 18-6 20 10 4 20 0 20-20z" fill="#8fa7d3"/><path d="M26 47h12M25 52h11" stroke="#7088b8" stroke-width="1.5"/>`,
    eyes: [22, 42, 31],
    mouthY: null,
  },
  {
    // Monyet
    bg: "#bfe3f7",
    body: `<circle cx="10" cy="36" r="8" fill="#7d4a2c"/><circle cx="54" cy="36" r="8" fill="#7d4a2c"/><circle cx="10" cy="36" r="4" fill="#f2cda0"/><circle cx="54" cy="36" r="4" fill="#f2cda0"/><circle cx="32" cy="35" r="22" fill="#7d4a2c"/><circle cx="23" cy="34" r="10" fill="#f2cda0"/><circle cx="41" cy="34" r="10" fill="#f2cda0"/><ellipse cx="32" cy="46" rx="15" ry="10" fill="#f2cda0"/><path d="M29 41q1.5 1.5 0 2M35 41q-1.5 1.5 0 2" stroke="#7d4a2c" stroke-width="1.6" fill="none" stroke-linecap="round"/>`,
    eyes: [23, 41, 34],
    mouthY: 48,
  },
  {
    // Kelinci
    bg: "#d81b68",
    body: `<ellipse cx="22" cy="16" rx="6.5" ry="15" transform="rotate(-9 22 16)" fill="#fff3f7"/><ellipse cx="42" cy="16" rx="6.5" ry="15" transform="rotate(9 42 16)" fill="#fff3f7"/><ellipse cx="22" cy="17" rx="3" ry="10" transform="rotate(-9 22 17)" fill="#f7a8c2"/><ellipse cx="42" cy="17" rx="3" ry="10" transform="rotate(9 42 17)" fill="#f7a8c2"/><ellipse cx="32" cy="41" rx="21" ry="18" fill="#fff3f7"/><circle cx="17" cy="46" r="4" fill="#fbc4d5"/><circle cx="47" cy="46" r="4" fill="#fbc4d5"/><path d="M29.5 43h5L32 46z" fill="#e0567f"/>`,
    eyes: [23, 41, 38],
    mouthY: 48,
  },
  {
    // Panda
    bg: "#ffb21f",
    body: `<circle cx="14" cy="19" r="9" fill="#1e2438"/><circle cx="50" cy="19" r="9" fill="#1e2438"/><ellipse cx="32" cy="37" rx="23" ry="21" fill="#fff"/><ellipse cx="22" cy="36" rx="7.5" ry="9" transform="rotate(20 22 36)" fill="#1e2438"/><ellipse cx="42" cy="36" rx="7.5" ry="9" transform="rotate(-20 42 36)" fill="#1e2438"/><ellipse cx="32" cy="43" rx="4" ry="2.7" fill="#1e2438"/>`,
    eyes: [23, 41, 35],
    eyeColor: "#fff",
    mouthY: 48,
  },
  {
    // Bebek
    bg: "#7d8bf0",
    body: `<path d="M30 17c-6-6-2-11 2-8 2-6 9-3 5 3 4 0 4 4-1 6z" fill="#f2b90f"/><circle cx="32" cy="36" r="21" fill="#ffd840"/><ellipse cx="32" cy="46" rx="15" ry="7" fill="#f58a1c"/><path d="M18 46q14 5 28 0" stroke="#c56205" stroke-width="1.8" fill="none"/>`,
    eyes: [23, 41, 33],
    mouthY: null,
  },
];

function face({ eyes: [l, r, y], eyeColor = "#141b33", mouthY }: Animal, mood: Mood): string {
  const pair = (draw: (x: number) => string) => draw(l) + draw(r);
  const line = (d: string, width = 2.4) =>
    `<path d="${d}" fill="none" stroke="${eyeColor}" stroke-width="${width}" stroke-linecap="round"/>`;
  const dots = (radius: number, dx = 0, dy = 0) =>
    `<g class="eyes">${pair((x) => `<circle cx="${x + dx}" cy="${y + dy}" r="${radius}" fill="${eyeColor}"/><circle cx="${x + dx + 1.2}" cy="${y + dy - 1.2}" r="${radius / 3.2}" fill="${eyeColor === "#fff" ? "#1e2438" : "#fff"}"/>`)}</g>`;

  const look: Record<Mood, string> = {
    biasa: dots(3.4),
    mikir: dots(3.4, 1.6, -1.8),
    santai: dots(3.4),
    senang: pair((x) => line(`M${x - 4} ${y + 1.5}q4-6 8 0`)),
    sedih: dots(3) + `<path class="tear" d="M${r + 1} ${y + 5}q4 5 0 6.5-4-1.5 0-6.5z" fill="#56b5f5"/>`,
    heboh: dots(4.8),
    tidur: pair((x) => line(`M${x - 4} ${y}q4 4 8 0`)),
  };
  if (mouthY === null) return look[mood];

  const m = mouthY;
  const ink = (d: string) => `<path d="${d}" fill="none" stroke="#141b33" stroke-width="2" stroke-linecap="round"/>`;
  const mouth: Record<Mood, string> = {
    biasa: ink(`M28 ${m}q4 3 8 0`),
    mikir: ink(`M31 ${m + 1}h6`),
    santai: ink(`M26 ${m - 0.5}q6 5 12 0`),
    senang: `<path d="M25 ${m - 1}h14q-1 8-7 8t-7-8z" fill="#8d0e2b"/>`,
    sedih: ink(`M27 ${m + 3}q5-5 10 0`),
    heboh: `<ellipse cx="32" cy="${m + 2}" rx="5" ry="5.5" fill="#8d0e2b"/>`,
    tidur: ink(`M30 ${m + 1}h4`),
  };
  return look[mood] + mouth[mood];
}

export function avatar(look: number, mood: Mood = "biasa"): SVGElement {
  const animal = ANIMALS[look % ANIMALS.length]!;
  return svg(
    `<svg viewBox="0 0 64 64" class="avatar mood-${mood}" style="--blink:${(look * 0.73) % 4}s" aria-hidden="true"><circle cx="32" cy="35" r="29" fill="${animal.bg}"/><g class="animal">${animal.body}${face(animal, mood)}</g></svg>`,
  );
}

export function moodOf(seat: SeatView, view: RoomView): Mood {
  if (!seat.connected) return "tidur";
  if (seat.result?.kind === "murni") return "heboh";
  if (seat.delta) return seat.delta > 0 ? "senang" : "sedih";
  if (seat.id === view.turnId) return "mikir";
  return seat.done ? "santai" : "biasa";
}
