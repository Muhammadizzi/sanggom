import type { Rng } from "../core/types";

/** RNG dengan seed (mulberry32). Hasil sama untuk seed yang sama, berguna untuk testing dan replay. */
export function createSeededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Angka acak [0, 1) dari generator kriptografis, supaya kocokan tidak bisa ditebak. */
export const secureRng: Rng = () => {
  const [high, low] = crypto.getRandomValues(new Uint32Array(2)) as unknown as [number, number];
  return ((high >>> 11) * 2 ** 32 + low) / 2 ** 53;
};

/** Kode acak heksadesimal untuk id dan token. */
export function randomHex(bytes: number): string {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
