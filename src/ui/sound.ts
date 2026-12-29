/**
 * Semua suara dibuat langsung di browser, jadi tidak ada file yang harus diunduh.
 *
 * Penting: jangan beri suara khusus saat seseorang lewat 30 atau murni sebelum kartunya dibuka.
 * Orang yang duduk di sebelahnya bisa mendengar.
 */

const MUTE_KEY = "sanggom-bisu";

let context: AudioContext | null = null;
let output: AudioNode | null = null;
let noise: AudioBuffer | null = null;
let muted = readMuted();

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export const isMuted = () => muted;

export function toggleMuted(): void {
  muted = !muted;
  try {
    localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    // Mode privat: pilihan tidak diingat, tapi tetap berlaku sekarang.
  }
  if (!muted) {
    unlockSound();
    play("giliranmu");
  }
}

/** Browser baru mengizinkan suara setelah layar disentuh, dan iPhone bisa menjedanya lagi. */
export function unlockSound(): void {
  if (muted || typeof AudioContext === "undefined") return;
  if (!context) {
    context = new AudioContext();
    const limiter = context.createDynamicsCompressor();
    const volume = context.createGain();
    volume.gain.value = 0.55;
    volume.connect(limiter).connect(context.destination);
    output = volume;
    noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (context.state !== "running") void context.resume();
}

/** Gesekan kartu: derau yang disaring. */
function swish(at: number, length: number, from: number, to: number, gain: number): void {
  const source = context!.createBufferSource();
  source.buffer = noise;
  const filter = context!.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 0.9;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + length);
  const env = context!.createGain();
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + length * 0.25);
  env.gain.exponentialRampToValueAtTime(0.0001, at + length);
  source.connect(filter).connect(env).connect(output!);
  source.start(at, Math.random() * 0.5, length + 0.02);
}

function tone(at: number, from: number, length: number, gain: number, type: OscillatorType = "triangle", to = from): void {
  const osc = context!.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + length);
  const env = context!.createGain();
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.008);
  env.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(env).connect(output!);
  osc.start(at);
  osc.stop(at + length + 0.02);
}

/** Kentongan: ketukan bambu berongga. */
function tok(at: number, pitch: number, gain = 0.6): void {
  tone(at, pitch, 0.09, gain, "triangle", pitch * 0.86);
  tone(at, pitch * 2.42, 0.035, gain * 0.35, "sine");
  swish(at, 0.03, 2400, 1500, gain * 0.5);
}

/** Bilah gamelan: nada dasar dengan gaung logam yang tidak harmonis. */
function bilah(at: number, pitch: number, length: number, gain: number): void {
  tone(at, pitch, length, gain, "sine");
  tone(at, pitch * 2.74, length * 0.45, gain * 0.34, "sine");
  tone(at, pitch * 5.18, length * 0.18, gain * 0.16, "sine");
}

function gong(at: number, gain: number): void {
  tone(at, 98, 2.6, gain, "sine", 94);
  tone(at, 99.7, 2.6, gain * 0.8, "sine", 95.5);
  tone(at, 263, 1.2, gain * 0.22, "sine");
}

/** Tangga nada mirip slendro, lima nada per oktaf. */
const SLENDRO = [523, 599, 690, 798, 915, 1046, 1198, 1380, 1596, 1830];
const gamelan = (at: number, notes: number[], step: number, length: number, gain: number) =>
  notes.forEach((n, i) => bilah(at + i * step, SLENDRO[n]!, length, gain));

const SOUNDS = {
  masuk: (t) => gamelan(t, [0, 2], 0.11, 0.4, 0.2),
  kocok: (t) => {
    for (let i = 0; i < 11; i++) swish(t + i * 0.042, 0.05, 1700 + (i % 3) * 500, 3400, 0.5);
    for (let i = 0; i < 6; i++) swish(t + 0.52 + i * 0.09, 0.08, 1100, 3000, 0.5);
  },
  porsi: (t) => {
    for (let i = 0; i < 3; i++) swish(t + i * 0.06, 0.07, 1400, 3200, 0.55);
  },
  ambil: (t) => {
    swish(t, 0.16, 900, 3600, 0.8);
    tone(t + 0.3, 190, 0.05, 0.35, "sine", 100);
  },
  /** Dua ketukan jari di tikar. */
  sudah: (t) => {
    tone(t, 210, 0.07, 0.7, "sine", 90);
    tone(t + 0.13, 210, 0.08, 0.7, "sine", 85);
  },
  giliranmu: (t) => {
    tok(t, 640);
    tok(t + 0.13, 640);
    tok(t + 0.36, 820, 0.7);
  },
  buka: (t) => {
    swish(t, 0.1, 2600, 1200, 0.6);
    swish(t + 0.08, 0.1, 2800, 1300, 0.5);
    tone(t + 0.12, 170, 0.06, 0.4, "sine", 90);
  },
  koin: (t) => {
    for (let i = 0; i < 6; i++) tone(t + 0.12 + i * 0.06, 2100 + (i % 2) * 420, 0.07, 0.12, "sine");
  },
  menang: (t) => gamelan(t, [2, 4, 5, 7], 0.12, 0.6, 0.26),
  kalah: (t) => {
    bilah(t, 345, 0.5, 0.24);
    bilah(t + 0.2, 299, 0.5, 0.24);
    bilah(t + 0.42, 261, 0.9, 0.24);
  },
  pas30: (t) => {
    gamelan(t, [5, 7, 5, 8, 9], 0.095, 0.55, 0.26);
    gong(t + 0.48, 0.24);
  },
  murni: (t) => {
    gong(t, 0.34);
    gamelan(t + 0.1, [0, 2, 3, 5, 4, 5, 7, 8, 7, 8, 9], 0.095, 0.5, 0.24);
    gong(t + 1.2, 0.36);
    for (const n of [5, 7, 9]) bilah(t + 1.2, SLENDRO[n]!, 1.2, 0.15);
  },
  detik: (t) => tok(t, 980, 0.28),
} satisfies Record<string, (at: number) => void>;

export type SoundName = keyof typeof SOUNDS;

export function play(name: SoundName, delay = 0): void {
  // Kalau belum diizinkan, lewati saja. Suara yang menumpuk lalu berbunyi bersamaan lebih mengganggu.
  if (muted || context?.state !== "running" || document.hidden) return;
  SOUNDS[name](context.currentTime + 0.01 + delay);
}

/** Jangkrik malam, sangat pelan, hanya selama di dalam room. */
let ambience: ReturnType<typeof setInterval> | null = null;

export function setAmbience(on: boolean): void {
  if (!on) {
    if (ambience !== null) clearInterval(ambience);
    ambience = null;
    return;
  }
  ambience ??= setInterval(() => {
    if (muted || context?.state !== "running" || document.hidden || Math.random() > 0.55) return;
    const start = context.currentTime + Math.random() * 0.6;
    const pitch = 4100 + Math.random() * 500;
    const chirps = 2 + Math.floor(Math.random() * 3);
    for (let c = 0; c < chirps; c++) {
      for (let i = 0; i < 4; i++) tone(start + c * 0.24 + i * 0.032, pitch, 0.028, 0.018, "sine");
    }
  }, 1100);
}
