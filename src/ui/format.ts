import type { HandResult } from "../game/hand";

const number = new Intl.NumberFormat("id-ID");

export const coins = (n: number) => number.format(n);

export function signedCoins(n: number): string {
  if (n === 0) return "0";
  return `${n > 0 ? "+" : "−"}${number.format(Math.abs(n))}`;
}

export function resultLabel(result: HandResult): string {
  switch (result.kind) {
    case "murni":
      return `Murni ${result.total}`;
    case "lewat":
      return `Lewat ${result.total}`;
    case "pas30":
      return "Pas 30";
    case "biasa":
      return String(result.total);
  }
}
