import { PING_MS, WS_PATH, type ClientMessage, type RoomView, type ServerMessage } from "./protocol";

interface Handlers {
  onState(view: RoomView): void;
  onError(message: string): void;
  onClosed(message: string): void;
  onConnection(online: boolean): void;
}

interface Session {
  code: string;
  token: string;
  lanUrl: string | null;
}

const KEY = "sanggom-room";

/**
 * Sesi disimpan per tab (sessionStorage), jadi beberapa tab di satu laptop bisa jadi orang yang berbeda.
 * Salinannya di localStorage dipakai untuk kembali ke room setelah tab di HP tertutup.
 */
function store(area: "sessionStorage" | "localStorage", value?: Session | null): Session | null {
  try {
    if (value === null) window[area].removeItem(KEY);
    else if (value) window[area].setItem(KEY, JSON.stringify(value));
    return JSON.parse(window[area].getItem(KEY) ?? "null") as Session | null;
  } catch {
    return value ?? null;
  }
}

export class GameClient {
  private ws: WebSocket | null = null;
  private session: Session | null = store("sessionStorage");
  private queue: ClientMessage[] = [];
  private retry = 0;
  private lastMessage = 0;

  constructor(private readonly on: Handlers) {
    // HP sering memutus koneksi saat layar mati. Sambungkan lagi begitu halaman terlihat.
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible" || !this.session) return;
      if (this.ws) this.checkAlive();
      else this.connect();
    });
    setInterval(() => this.session && this.send({ t: "ping" }), PING_MS);
  }

  get roomCode(): string | null {
    return this.session?.code ?? null;
  }

  get lanUrl(): string | null {
    return this.session?.lanUrl ?? null;
  }

  /** Room terakhir di HP ini, kalau tab sebelumnya tertutup. */
  get lastRoom(): string | null {
    return this.session ? null : (store("localStorage")?.code ?? null);
  }

  rejoinLast(): void {
    this.session = store("localStorage");
    if (this.session) this.connect();
  }

  connect(): void {
    if (this.ws) return;
    const scheme = location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${scheme}://${location.host}${WS_PATH}`);
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      if (this.session) this.write({ t: "resume", code: this.session.code, token: this.session.token });
      for (const message of this.queue.splice(0)) this.write(message);
    };
    ws.onmessage = (event) => {
      this.lastMessage = performance.now();
      this.receive(JSON.parse(String(event.data)) as ServerMessage);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.session) {
        this.on.onConnection(false);
        setTimeout(() => this.connect(), Math.min(5000, 400 * 2 ** this.retry++));
      } else if (this.queue.length > 0) {
        this.queue = [];
        this.on.onError("Tidak bisa terhubung ke server. Cek koneksi internet kamu.");
      }
    };
  }

  /** Setelah HP dibuka lagi, koneksi lama sering terlihat hidup padahal sudah mati. */
  private checkAlive(): void {
    const ws = this.ws;
    const asked = performance.now();
    this.send({ t: "ping" });
    setTimeout(() => {
      if (!ws || this.ws !== ws || this.lastMessage >= asked) return;
      this.ws = null;
      ws.close();
      this.on.onConnection(false);
      this.connect();
    }, 3000);
  }

  /** Untuk membuat atau masuk room: ditunda sampai koneksi siap. */
  enter(message: Extract<ClientMessage, { t: "create" | "join" }>): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.write(message);
    else {
      this.queue = [message];
      this.connect();
    }
  }

  /** Aksi di dalam room. Diabaikan saat koneksi putus, supaya tidak terkirim terlambat. */
  send(message: ClientMessage): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.write(message);
    return true;
  }

  leave(): void {
    this.send({ t: "leave" });
    this.forget();
  }

  private forget(): void {
    this.session = null;
    store("sessionStorage", null);
    store("localStorage", null);
  }

  private write(message: ClientMessage): void {
    this.ws?.send(JSON.stringify(message));
  }

  private receive(message: ServerMessage): void {
    switch (message.t) {
      case "joined":
        this.session = { code: message.code, token: message.token, lanUrl: message.lanUrl };
        store("sessionStorage", this.session);
        store("localStorage", this.session);
        this.on.onConnection(true);
        break;
      case "state":
        if (this.session) this.on.onState(message.view);
        break;
      case "error":
        this.on.onError(message.message);
        break;
      case "closed":
        this.forget();
        this.on.onClosed(message.message);
        break;
    }
  }
}
