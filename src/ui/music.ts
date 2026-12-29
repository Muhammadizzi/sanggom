import { runningAudio, soundSettings } from "./sound";

/**
 * Musik latar lofi kafe, orisinal, dimainkan langsung oleh browser.
 * Akornya tetap, melodinya disusun ulang terus, jadi tidak terasa berulang dan tidak ada file yang diunduh.
 */

const BEAT = 60 / 76;
const BAR = BEAT * 4;
const LEVEL = 0.62;
/** Ketukan "dan" dimainkan agak terlambat, ciri khas lofi. */
const SWING = 0.6;

interface Chord {
  bass: number;
  notes: number[];
}

/** Nomor nada MIDI. Dua bagian, masing-masing delapan birama, di F mayor. */
const SECTIONS: Chord[][] = [
  [
    { bass: 41, notes: [57, 60, 64, 67] },
    { bass: 45, notes: [55, 59, 60, 64] },
    { bass: 38, notes: [53, 57, 60, 64] },
    { bass: 43, notes: [53, 57, 58, 62] },
    { bass: 48, notes: [52, 57, 58, 62] },
    { bass: 41, notes: [55, 57, 60, 64] },
    { bass: 46, notes: [53, 57, 60, 62] },
    { bass: 48, notes: [53, 55, 58, 62] },
  ],
  [
    { bass: 46, notes: [53, 57, 60, 62] },
    { bass: 48, notes: [52, 55, 58, 62] },
    { bass: 45, notes: [55, 59, 60, 64] },
    { bass: 38, notes: [53, 57, 60, 64] },
    { bass: 43, notes: [53, 57, 58, 62] },
    { bass: 48, notes: [52, 57, 58, 62] },
    { bass: 41, notes: [57, 60, 64, 67] },
    { bass: 41, notes: [55, 57, 60, 62] },
  ],
];

/** Pentatonis F, supaya melodi apa pun tetap cocok dengan akornya. */
const SCALE = [69, 72, 74, 77, 79, 81, 84];

/** Pola irama dua birama, dalam hitungan setengah ketukan (0 sampai 15). */
const RHYTHMS = [
  [0, 3, 4, 6, 10],
  [1, 2, 4, 7, 8, 11],
  [0, 2, 3, 6, 9, 12],
  [2, 4, 5, 8, 10, 11],
];

type Motif = { at: number; step: number }[];

const hertz = (note: number) => 440 * 2 ** ((note - 69) / 12);
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
const human = () => (Math.random() - 0.5) * 0.018;
/** Setengah ketukan ke-n menjadi detik, dengan ayunan. */
const eighth = (n: number) => (Math.floor(n / 2) + (n % 2) * SWING) * BEAT;

function newMotif(): Motif {
  let step = 1 + Math.floor(Math.random() * 4);
  return pick(RHYTHMS).map((at) => {
    step = Math.min(SCALE.length - 1, Math.max(0, step + pick([-2, -1, -1, 1, 1, 2])));
    return { at, step };
  });
}

class Player {
  private readonly bus: GainNode;
  /** Jalur piano dan melodi yang diberi gema. */
  private readonly wet: GainNode;
  private nextBar: number;
  private bar = 0;
  private motifs: [Motif, Motif] = [newMotif(), newMotif()];

  constructor(
    private readonly context: AudioContext,
    private readonly noise: AudioBuffer,
  ) {
    this.bus = context.createGain();
    // Seperti terdengar dari radio kecil: nada tingginya diredam.
    const warm = context.createBiquadFilter();
    warm.type = "lowpass";
    warm.frequency.value = 2600;
    this.bus.connect(warm).connect(context.destination);

    this.wet = context.createGain();
    const echo = context.createDelay(1);
    echo.delayTime.value = BEAT * SWING;
    const feedback = context.createGain();
    feedback.gain.value = 0.34;
    const dim = context.createBiquadFilter();
    dim.type = "lowpass";
    dim.frequency.value = 1500;
    this.wet.connect(this.bus);
    this.wet.connect(echo).connect(dim).connect(feedback).connect(echo);
    feedback.connect(this.bus);
    this.bus.gain.setValueAtTime(0.0001, context.currentTime);
    this.bus.gain.exponentialRampToValueAtTime(LEVEL, context.currentTime + 2.5);
    this.nextBar = context.currentTime + 0.1;
  }

  /** Susun birama berikutnya sedikit sebelum waktunya. */
  fill(): void {
    // Kalau halaman sempat tertidur, mulai lagi dari sekarang, jangan mengejar yang terlewat.
    if (this.nextBar < this.context.currentTime) this.nextBar = this.context.currentTime + 0.1;
    while (this.nextBar < this.context.currentTime + 1.6) {
      this.playBar(this.nextBar);
      this.nextBar += BAR;
    }
  }

  duck(seconds: number): void {
    const now = this.context.currentTime;
    const gain = this.bus.gain;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(LEVEL * 0.22, now, 0.08);
    gain.setTargetAtTime(LEVEL, now + seconds, 0.6);
  }

  stop(): void {
    const now = this.context.currentTime;
    this.bus.gain.cancelScheduledValues(now);
    this.bus.gain.setTargetAtTime(0, now, 0.12);
    setTimeout(() => this.bus.disconnect(), 900);
  }

  private playBar(at: number): void {
    const inSection = this.bar % 8;
    const { bass, notes } = SECTIONS[Math.floor(this.bar / 8) % SECTIONS.length]![inSection]!;
    if (inSection === 0) this.motifs = [newMotif(), newMotif()];

    // Piano elektrik: akor panjang di ketukan pertama, sentuhan pendek setelahnya.
    notes.forEach((n, i) => this.keys(at + i * 0.018 + human(), n, BAR * 1.05, 0.075));
    // Alunan lembut di belakang, menyambung sampai birama berikutnya.
    for (const n of notes) this.pad(at, n);
    notes.slice(1).forEach((n) => this.keys(at + eighth(5) + human(), n, 0.7, 0.042));

    this.bass(at, bass, BEAT * 1.7, 0.2);
    this.bass(at + eighth(5), bass, BEAT * 0.8, 0.13);
    if (inSection % 2 === 1) this.bass(at + eighth(7), bass + 7, BEAT * 0.4, 0.1);

    this.kick(at);
    this.kick(at + eighth(5));
    for (const beat of [1, 3]) this.brush(at + beat * BEAT + human(), 0.16, 1900, 0.13);
    for (let n = 0; n < 8; n++) this.brush(at + eighth(n) + human(), 0.045, 6500, n % 2 ? 0.05 : 0.032);

    // Melodi: motif A, A, B, lalu istirahat, supaya ada ruang bernapas.
    const phrase = Math.floor(inSection / 2);
    if (phrase < 3) {
      const motif = this.motifs[phrase === 2 ? 1 : 0];
      const half = inSection % 2;
      for (const { at: position, step } of motif) {
        if (Math.floor(position / 8) === half) this.bell(at + eighth(position % 8) + human(), SCALE[step]!);
      }
    }

    // Gemeresik piringan hitam.
    for (let i = 0; i < 5; i++) this.brush(at + Math.random() * BAR, 0.006, 3200, 0.02 + Math.random() * 0.03);
    this.bar++;
  }

  private voice(at: number, frequency: number, length: number, gain: number, attack: number, type: OscillatorType = "sine"): void {
    const osc = this.context.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    // Sedikit sumbang, seperti kaset lama.
    osc.detune.value = (Math.random() - 0.5) * 9;
    const env = this.context.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(gain, at + attack);
    // Turun cepat di awal, lalu mengalun, seperti dawai piano.
    env.gain.exponentialRampToValueAtTime(gain * 0.4, at + attack + length * 0.3);
    env.gain.exponentialRampToValueAtTime(0.0008, at + length);
    osc.connect(env).connect(this.wet);
    osc.start(at);
    osc.stop(at + length + 0.03);
  }

  private pad(at: number, note: number): void {
    const osc = this.context.createOscillator();
    osc.frequency.value = hertz(note);
    osc.detune.value = 6;
    const env = this.context.createGain();
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(0.026, at + 0.7);
    env.gain.setValueAtTime(0.026, at + BAR - 0.3);
    env.gain.linearRampToValueAtTime(0, at + BAR + 0.5);
    osc.connect(env).connect(this.bus);
    osc.start(at);
    osc.stop(at + BAR + 0.55);
  }

  private keys(at: number, note: number, length: number, gain: number): void {
    const f = hertz(note);
    this.voice(at, f, length, gain, 0.012, "triangle");
    this.voice(at, f * 2, length * 0.5, gain * 0.32, 0.008);
  }

  private bass(at: number, note: number, length: number, gain: number): void {
    this.voice(at, hertz(note), length, gain, 0.02);
    this.voice(at, hertz(note + 12), length * 0.6, gain * 0.28, 0.02, "triangle");
  }

  /** Kotak musik kecil. */
  private bell(at: number, note: number): void {
    const f = hertz(note);
    this.voice(at, f, 1.1, 0.085, 0.006);
    this.voice(at, f * 2, 0.5, 0.03, 0.004);
    this.voice(at, f * 4, 0.16, 0.012, 0.003);
  }

  private kick(at: number): void {
    const osc = this.context.createOscillator();
    osc.frequency.setValueAtTime(115, at);
    osc.frequency.exponentialRampToValueAtTime(46, at + 0.11);
    const env = this.context.createGain();
    env.gain.setValueAtTime(0.32, at);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
    osc.connect(env).connect(this.bus);
    osc.start(at);
    osc.stop(at + 0.22);
  }

  /** Sikat drum, simbal kecil, dan gemeresik: derau pendek pada warna yang berbeda. */
  private brush(at: number, length: number, frequency: number, gain: number): void {
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    const filter = this.context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = frequency;
    filter.Q.value = 0.7;
    const env = this.context.createGain();
    env.gain.setValueAtTime(gain, at);
    env.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(filter).connect(env).connect(this.bus);
    source.start(at, Math.random() * 0.8, length + 0.02);
  }
}

let wanted = false;
let player: Player | null = null;

/** Nyala selama di dalam room, kalau pemain tidak mematikannya. */
export function setMusic(on: boolean): void {
  wanted = on;
  update();
}

/** Kecilkan musik sebentar supaya perayaan terdengar jelas. */
export function duckMusic(seconds: number): void {
  player?.duck(seconds);
}

function update(): void {
  const audio = wanted && soundSettings().musik ? runningAudio() : null;
  if (!audio) {
    player?.stop();
    player = null;
    return;
  }
  player ??= new Player(audio.context, audio.noise);
  player.fill();
}

setInterval(update, 400);
