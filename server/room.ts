import type { Rng } from "../src/core/types";
import { BANDAR_NERVE, BOT_CHARACTERS, wantsCard } from "../src/game/bot";
import { evaluateHand } from "../src/game/hand";
import * as R from "../src/game/round";
import { compareWithBandar, settlePayments } from "../src/game/settle";
import {
  LOOKS,
  type BotSetup,
  type ClientMessage,
  type RoomConfig,
  type RoomView,
  type SeatView,
  type ServerMessage,
} from "../src/net/protocol";
import { randomHex } from "../src/utils/random";

export const PICK_MS = 30_000;
export const TURN_MS = 30_000;
export const OPEN_MS = 15_000;
export const REVEAL_STEP_MS = 1_800;
/** Jeda setelah murni atau pas 30 terbuka, supaya perayaannya sempat terlihat. */
export const SPECIAL_STEP_MS = 2_900;
/** Cukup lama supaya bandar sempat mengundang teman lewat aplikasi lain. HP memutus koneksi saat browser ditinggal. */
export const GONE_MS = 15 * 60_000;

type Send = (message: ServerMessage) => void;
type Timer = ReturnType<typeof setTimeout>;

function cancel(timer: Timer | undefined): void {
  if (timer !== undefined) clearTimeout(timer);
}

interface Member {
  id: string;
  token: string;
  name: string;
  look: number;
  coins: number;
  /** Terisi kalau ini bot. Lihat wantsCard untuk arti nerve. */
  bot?: { nerve: number };
  send: Send | null;
  /** Keluar di tengah ronde: kursinya dihapus setelah ronde selesai. */
  left: boolean;
  goneTimer?: Timer;
}

interface Outcome {
  delta: number;
  multiplier: number | null;
}

export type RoomAction = Exclude<ClientMessage, { t: "create" | "join" | "resume" | "ping" }>;

/** Isi room yang bisa disimpan sebagai JSON, supaya room tetap ada setelah server dijalankan ulang. */
export interface RoomSnapshot {
  code: string;
  config: RoomConfig;
  hostId: string;
  members: Omit<Member, "send" | "goneTimer">[];
  round: R.Round | null;
  roundNo: number;
  outcomes: [string, Outcome][];
  deadline: Deadline | null;
}

interface Deadline {
  at: number;
  duration: number;
}

interface RoomHooks {
  onClose(): void;
  /** Dipanggil setiap keadaan room berubah. */
  onChange?(): void;
}

function revealPause(round: R.Round): number {
  const { kind } = evaluateHand(round.seats[round.revealed - 1]!.cards);
  return kind === "murni" || kind === "pas30" ? SPECIAL_STEP_MS : REVEAL_STEP_MS;
}

/** Satu room. Semua kartu hanya ada di sini; tiap orang menerima viewFor(id) miliknya sendiri. */
export class Room {
  /** Indeks 0 selalu bandar: pembuat room, atau bot kalau pembuatnya memilih jadi pemain. */
  private members: Member[] = [];
  private hostId = "";
  private botTimer: Timer | undefined;
  private botMove: string | null = null;
  private round: R.Round | null = null;
  private roundNo = 0;
  private outcomes = new Map<string, Outcome>();
  private timer: Timer | undefined;
  private deadline: Deadline | null = null;
  private closed = false;

  constructor(
    readonly code: string,
    private readonly config: RoomConfig,
    private readonly rng: Rng,
    private readonly hooks: RoomHooks,
  ) {}

  snapshot(): RoomSnapshot {
    return {
      code: this.code,
      config: this.config,
      hostId: this.hostId,
      members: this.members.map(({ send: _send, goneTimer: _timer, ...rest }) => rest),
      round: this.round,
      roundNo: this.roundNo,
      outcomes: [...this.outcomes],
      deadline: this.deadline,
    };
  }

  /** Hidupkan lagi room dari snapshot. Semua orang dianggap terputus sampai mereka menyambung. */
  static restore(saved: RoomSnapshot, rng: Rng, hooks: RoomHooks): Room {
    const room = new Room(saved.code, saved.config, rng, hooks);
    room.members = saved.members.map((m, i) => ({ ...m, look: m.look ?? i, send: null }));
    room.hostId = saved.hostId ?? saved.members[0]!.id;
    room.round = saved.round;
    room.roundNo = saved.roundNo;
    room.outcomes = new Map(saved.outcomes);
    for (const m of room.members) if (!m.left && !m.bot) room.waitForReturn(m);
    if (saved.deadline) {
      // Beri sedikit waktu untuk menyambung lagi sebelum giliran dianggap habis.
      const left = Math.max(5000, saved.deadline.at - Date.now());
      room.schedule(left, saved.deadline.duration);
    }
    room.planBots();
    return room;
  }

  // ---------- Keluar masuk room ----------

  join(name: string, send: Send): Member {
    if (this.nameTaken(name)) throw new R.RuleError("Nama itu sudah dipakai di room ini. Pakai nama lain.");
    if (this.isFull()) {
      // Bot mengalah untuk orang sungguhan.
      const bot = this.members.slice(1).filter((m) => m.bot && !m.left).at(-1);
      if (!bot) throw new R.RuleError(`Room ini sudah penuh (${R.MAX_PEOPLE} orang).`);
      this.leave(bot.id);
    }
    const member: Member = {
      id: randomHex(4),
      token: randomHex(16),
      name,
      look: this.freeLook(),
      coins: this.members.length === 0 ? this.config.bandarCoins : this.config.pemainCoins,
      send,
      left: false,
    };
    if (this.members.length === 0) this.hostId = member.id;
    this.members.push(member);
    return member;
  }

  private isFull(): boolean {
    return this.members.filter((m) => !m.left).length >= R.MAX_PEOPLE;
  }

  private nameTaken(name: string): boolean {
    return this.members.some((m) => !m.left && m.name.toLowerCase() === name.toLowerCase());
  }

  /** Isi room baru dengan bot, termasuk sebagai bandar kalau pembuatnya mau jadi pemain. */
  seatBots({ count, role }: BotSetup): void {
    if (role === "pemain") {
      const [host] = this.members;
      host!.coins = this.config.pemainCoins;
      const bandar = this.newBot();
      this.members = [{ ...bandar, bot: { nerve: BANDAR_NERVE }, coins: this.config.bandarCoins }, host!];
    }
    while (this.members.length < Math.min(count + 1, R.MAX_PEOPLE)) this.members.push(this.newBot());
  }

  private newBot(): Member {
    const free = BOT_CHARACTERS.filter((c) => !this.nameTaken(c.name));
    const { name, nerve } = free[Math.floor(this.rng() * free.length)]!;
    return {
      id: randomHex(4),
      token: randomHex(16),
      name,
      look: this.freeLook(),
      coins: this.config.pemainCoins,
      bot: { nerve },
      send: null,
      left: false,
    };
  }

  /** Karakter acak yang belum dipakai orang lain di room ini. */
  private freeLook(): number {
    const used = new Set(this.members.map((m) => m.look));
    const free = Array.from({ length: LOOKS }, (_, i) => i).filter((i) => !used.has(i));
    return free[Math.floor(this.rng() * free.length)] ?? 0;
  }

  resume(token: string, send: Send): Member | null {
    const member = this.members.find((m) => m.token === token && !m.left);
    if (!member) return null;
    member.send?.({ t: "closed", message: "Room ini dibuka di tab atau HP lain." });
    cancel(member.goneTimer);
    member.send = send;
    return member;
  }

  disconnect(id: string, send: Send): void {
    const member = this.members.find((m) => m.id === id);
    if (!member || member.send !== send) return;
    member.send = null;
    this.waitForReturn(member);
    this.broadcast();
  }

  private waitForReturn(member: Member): void {
    cancel(member.goneTimer);
    member.goneTimer = setTimeout(() => this.leave(member.id), GONE_MS);
  }

  private leave(id: string): void {
    const member = this.members.find((m) => m.id === id);
    if (!member || member.left) return;
    cancel(member.goneTimer);
    if (id === this.hostId) {
      this.close(id === this.members[0]!.id ? "Bandar menutup room ini." : "Pembuat room menutup room ini.");
      return;
    }
    member.left = true;
    member.send = null;
    if (this.isPlaying()) this.skipAbsentLeaver(id);
    else this.dropLeavers();
    this.broadcast();
  }

  private close(message: string): void {
    if (this.closed) return;
    this.closed = true;
    cancel(this.timer);
    cancel(this.botTimer);
    for (const m of this.members) {
      cancel(m.goneTimer);
      m.send?.({ t: "closed", message });
    }
    this.hooks.onClose();
  }

  // ---------- Aksi pemain ----------

  handle(id: string, action: RoomAction): void {
    const isBandar = this.members[0]?.id === id;
    const bandarOnly = () => {
      if (!isBandar) throw new R.RuleError("Hanya bandar yang bisa melakukan ini.");
    };
    const hostOnly = () => {
      if (id !== this.hostId) throw new R.RuleError("Hanya pembuat room yang bisa melakukan ini.");
    };
    const betweenRounds = () => {
      if (this.isPlaying()) throw new R.RuleError("Tunggu sampai ronde ini selesai.");
    };

    switch (action.t) {
      case "leave":
        this.leave(id);
        return;
      case "start":
        hostOnly();
        betweenRounds();
        this.startRound();
        break;
      case "refill": {
        hostOnly();
        betweenRounds();
        const target = this.members.slice(1).find((m) => m.id === action.id);
        if (target && target.coins === 0) target.coins = this.config.pemainCoins;
        break;
      }
      case "addBot":
        hostOnly();
        betweenRounds();
        if (this.isFull()) throw new R.RuleError(`Room ini sudah penuh (${R.MAX_PEOPLE} orang).`);
        this.members.push(this.newBot());
        break;
      case "removeBot": {
        hostOnly();
        betweenRounds();
        const bot = this.members.slice(1).find((m) => m.id === action.id && m.bot);
        if (bot) this.leave(bot.id);
        return;
      }
      case "resetCoins":
        hostOnly();
        betweenRounds();
        this.members.forEach((m, i) => {
          m.coins = i === 0 ? this.config.bandarCoins : this.config.pemainCoins;
        });
        break;
      case "pick":
        this.setRound(R.pickPortion(this.activeRound(), id, action.portion));
        break;
      case "draw":
        this.setRound(R.drawCard(this.activeRound(), id));
        break;
      case "stand":
        this.setRound(R.stand(this.activeRound(), id));
        break;
      case "reveal": {
        bandarOnly();
        const round = this.activeRound();
        if (round.revealed > 0) return;
        this.setRound(R.revealNext(round));
        break;
      }
    }
    this.broadcast();
  }

  // ---------- Jalannya ronde ----------

  private isPlaying(): boolean {
    return this.round !== null && this.round.phase !== "selesai";
  }

  private activeRound(): R.Round {
    if (!this.round || !this.isPlaying()) throw new R.RuleError("Ronde belum dimulai.");
    return this.round;
  }

  private eligible(): Member[] {
    return this.members.slice(1).filter((m) => !m.left && (m.bot || (m.send !== null && m.coins > 0)));
  }

  private canStart(): boolean {
    const host = this.members.find((m) => m.id === this.hostId)!;
    return !this.isPlaying() && this.members[0]!.coins > 0 && host.coins > 0 && this.eligible().length > 0;
  }

  private startRound(): void {
    const bandar = this.members[0]!;
    if (bandar.coins <= 0) throw new R.RuleError("Koin bandar habis. Ulang semua koin dulu.");
    if (this.members.find((m) => m.id === this.hostId)!.coins <= 0) throw new R.RuleError("Koinmu habis. Isi dulu.");
    // Bot yang bangkrut mengisi koinnya sendiri, supaya tidak perlu diurus.
    for (const m of this.members.slice(1)) if (m.bot && m.coins === 0) m.coins = this.config.pemainCoins;
    const round = R.createRound(bandar.id, this.eligible().map((m) => m.id), this.rng);
    this.members = this.members.filter((m) => !m.left);
    this.roundNo++;
    this.outcomes.clear();
    this.setRound(round);
  }

  /** Simpan keadaan baru, lalu pasang batas waktu untuk fase ini. */
  private setRound(next: R.Round): void {
    const before = this.round;
    this.round = next;

    if (next.phase === "buka" && before?.phase !== "buka") this.computeOutcomes(next);
    if (next.phase === "selesai") this.finishRound();

    // Porsi yang diambil orang lain tidak mengulang hitungan waktu memilih.
    if (next.phase === "pilih" && before?.phase === "pilih") return;

    cancel(this.timer);
    this.deadline = null;
    switch (next.phase) {
      case "pilih":
        this.schedule(PICK_MS);
        break;
      case "giliran": {
        const seat = next.seats[next.turn]!;
        if (this.members.find((m) => m.id === seat.id)?.left) this.setRound(R.stand(next, seat.id));
        else this.schedule(TURN_MS);
        break;
      }
      case "buka":
        this.schedule(next.revealed === 0 ? OPEN_MS : revealPause(next));
        break;
      case "selesai":
        break;
    }
  }

  private schedule(ms: number, duration = ms): void {
    this.deadline = { at: Date.now() + ms, duration };
    this.timer = setTimeout(() => {
      this.setRound(this.afterTimeout(this.activeRound()));
      this.broadcast();
    }, ms);
  }

  /** Yang terjadi kalau batas waktu fase ini habis. */
  private afterTimeout(round: R.Round): R.Round {
    switch (round.phase) {
      case "pilih":
        return R.pickForAbsent(round, this.rng);
      case "giliran":
        return R.stand(round, round.seats[round.turn]!.id);
      default:
        return R.revealNext(round);
    }
  }

  /**
   * Jadwalkan langkah bot berikutnya, dengan jeda seperti orang berpikir.
   * Dipanggil setiap ada perubahan. Kalau langkahnya masih sama, jadwal lama dibiarkan.
   */
  private planBots(): void {
    const next = this.nextBotMove();
    if ((next?.key ?? null) === this.botMove) return;
    cancel(this.botTimer);
    this.botMove = next?.key ?? null;
    if (!next) return;
    this.botTimer = setTimeout(() => {
      this.botMove = null;
      this.setRound(next.play(this.activeRound()));
      this.broadcast();
    }, next.delay);
  }

  private nextBotMove(): { key: string; delay: number; play(round: R.Round): R.Round } | null {
    const round = this.round;
    if (!round || !this.isPlaying()) return null;
    const bot = (id: string) => this.members.find((m) => m.id === id && !m.left)?.bot;
    const between = (min: number, max: number) => min + this.rng() * (max - min);
    const key = `${this.roundNo}-${round.phase}`;

    switch (round.phase) {
      case "pilih": {
        const waiting = (r: R.Round) => r.seats.slice(1).filter((s) => s.portion === null && bot(s.id));
        const left = waiting(round).length;
        if (left === 0) return null;
        // Orang diberi kesempatan memilih duluan, baru bot berebut satu per satu.
        const first = round.seats.every((s) => s.portion === null);
        return {
          key: `${key}-${left}`,
          delay: first ? between(1700, 2400) : between(450, 1150),
          play: (r) => R.pickForAbsent(r, this.rng, waiting(r)[Math.floor(this.rng() * left)]!.id),
        };
      }
      case "giliran": {
        const seat = round.seats[round.turn]!;
        const style = bot(seat.id);
        if (!style) return null;
        return {
          key: `${key}-${round.turn}-${seat.cards.length}`,
          delay: between(950, 1900),
          // Bot memutuskan dari viewFor miliknya, jadi yang dia tahu sama persis dengan yang boleh dilihat orang.
          play: (r) => (wantsCard(this.viewFor(seat.id), style.nerve) ? R.drawCard(r, seat.id) : R.stand(r, seat.id)),
        };
      }
      case "buka":
        if (round.revealed > 0 || !bot(round.seats[0]!.id)) return null;
        return { key, delay: 1600, play: R.revealNext };
      default:
        return null;
    }
  }

  private skipAbsentLeaver(id: string): void {
    const round = this.activeRound();
    if (!round.seats.some((s) => s.id === id)) {
      this.dropLeavers();
    } else if (round.phase === "pilih") {
      this.setRound(R.pickForAbsent(round, this.rng, id));
    } else if (round.phase === "giliran" && round.seats[round.turn]!.id === id) {
      this.setRound(R.stand(round, id));
    }
  }

  private computeOutcomes(round: R.Round): void {
    const [bandar, ...pemain] = round.seats;
    const bandarHand = evaluateHand(bandar!.cards);
    const coins = (id: string) => this.members.find((m) => m.id === id)!.coins;
    const { payments, bandarDelta } = settlePayments(
      coins(bandar!.id),
      pemain.map((s) => ({
        id: s.id,
        coins: coins(s.id),
        multiplier: compareWithBandar(bandarHand, evaluateHand(s.cards)),
      })),
      this.config.x1,
    );
    this.outcomes = new Map(payments.map((p) => [p.id, p]));
    this.outcomes.set(bandar!.id, { delta: bandarDelta, multiplier: null });
  }

  private finishRound(): void {
    for (const m of this.members) m.coins += this.outcomes.get(m.id)?.delta ?? 0;
  }

  private dropLeavers(): void {
    const seated = new Set(this.round?.seats.map((s) => s.id));
    // Setelah ronde selesai, kartu yang keluar tetap terlihat sampai ronde baru dimulai.
    this.members = this.members.filter((m) => !m.left || (this.round !== null && seated.has(m.id)));
  }

  // ---------- Yang dilihat tiap orang ----------

  viewFor(id: string): RoomView {
    const round = this.round;
    const seatOf = (memberId: string) => round?.seats.find((s) => s.id === memberId);
    const bandarId = this.members[0]!.id;
    const youAreBandar = id === bandarId;
    const youArePemainInRound = !youAreBandar && seatOf(id) !== undefined;

    const seats = this.members
      .filter((m) => !m.left || seatOf(m.id))
      .map((m): SeatView => {
        const index = round?.seats.findIndex((s) => s.id === m.id) ?? -1;
        const seat = round?.seats[index];
        const revealed = seat !== undefined && index < round!.revealed;
        const isBandar = m.id === bandarId;
        // Aturan inti kerahasiaan: kartu sendiri, sesama pemain, atau yang sudah dibuka.
        const visible = m.id === id || revealed || (youArePemainInRound && !isBandar);
        const outcome = this.outcomes.get(m.id);
        const showOutcome = revealed && (!isBandar || round!.phase === "selesai");
        return {
          id: m.id,
          name: m.name,
          look: m.look,
          role: isBandar ? "bandar" : "pemain",
          bot: m.bot !== undefined,
          coins: m.coins,
          connected: m.send !== null || (m.bot !== undefined && !m.left),
          inRound: seat !== undefined,
          cardCount: seat?.cards.length ?? 0,
          cards: seat && visible ? [...seat.cards] : null,
          done: seat?.done ?? false,
          result: seat && revealed ? evaluateHand(seat.cards) : null,
          delta: showOutcome ? (outcome?.delta ?? null) : null,
          multiplier: showOutcome ? (outcome?.multiplier ?? null) : null,
        };
      });

    const turnId = round?.phase === "giliran" ? round.seats[round.turn]!.id : null;
    return {
      code: this.code,
      you: id,
      host: this.hostId,
      config: this.config,
      roundNo: this.roundNo,
      phase: round?.phase ?? "lobby",
      seats,
      portions: round?.portions.map((_, i) => round.seats.find((s) => s.portion === i)?.id ?? null) ?? [],
      pileCount: round?.pile.length ?? 0,
      turnId,
      remainingMs: this.deadline ? Math.max(0, this.deadline.at - Date.now()) : null,
      durationMs: this.deadline?.duration ?? null,
      can: {
        start: id === this.hostId && this.canStart(),
        pick: round?.phase === "pilih" && youArePemainInRound && seatOf(id)!.portion === null,
        draw: round ? R.canDraw(round, id) : false,
        stand: turnId === id,
        reveal: youAreBandar && round?.phase === "buka" && round.revealed === 0,
      },
    };
  }

  broadcast(): void {
    if (this.closed) return;
    this.hooks.onChange?.();
    for (const m of this.members) m.send?.({ t: "state", view: this.viewFor(m.id) });
    this.planBots();
  }
}
