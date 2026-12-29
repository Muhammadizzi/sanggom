import "@fontsource/lilita-one/400.css";
import "@fontsource/barlow-semi-condensed/500.css";
import "@fontsource/barlow-semi-condensed/700.css";
import "./styles/main.css";
import { GameClient } from "./net/client";
import type { RoomView } from "./net/protocol";
import { confirmDialog, installDialog, rulesDialog, soundDialog, toast } from "./ui/dialogs";
import { el, morph } from "./ui/dom";
import { renderHome, renderResuming } from "./ui/home";
import { diffViews, type GameEvent } from "./ui/events";
import { askInstall } from "./ui/install";
import { duckMusic, setMusic } from "./ui/music";
import { animateCards, celebrate, flyCoins, moveLight, rememberCards, rollCoins } from "./ui/motion";
import { renderRoom } from "./ui/room";
import { play, unlockSound } from "./ui/sound";

const root = document.getElementById("app")!;
/** Jeda setelah ambil kartu, supaya ketukan ganda tidak mengambil dua kartu. */
const DRAW_PAUSE_MS = 450;

let view: RoomView | null = null;
let online = true;
let deadline = 0;
let lastDraw = 0;
let lastSecond = 0;

const client = new GameClient({
  onState(next) {
    const wasActive = isYourMove(view);
    const firstView = view === null;
    const events = diffViews(view, next);
    const purses = new Map(view?.seats.map((s) => [s.id, s.coins]));
    view = next;
    online = true;
    deadline = performance.now() + (next.remainingMs ?? 0);
    if (firstView) {
      root.replaceChildren();
      window.scrollTo(0, 0);
      setMusic(true);
    }
    if (!wasActive && isYourMove(next)) navigator.vibrate?.(60);
    const known = rememberCards(root);
    paint();
    if (!document.hidden) {
      animateCards(root, known, events);
      rollCoins(root, purses);
      react(events);
    }
  },
  onConnection(isOnline) {
    online = isOnline;
    paint();
  },
  onError: toast,
  onClosed(message) {
    toast(message);
    showHome();
  },
});

const isYourMove = (v: RoomView | null) => v !== null && (v.can.stand || v.can.pick || v.can.reveal);

function paint(): void {
  if (!view) return;
  const next = el("div", { id: "app" }, renderRoom(view, online));
  morph(root, next);
  moveLight(root, view);
  tick();
}

/** Suara dan perayaan untuk tiap kejadian. */
function react(events: readonly GameEvent[]): void {
  // Dua orang bisa melakukan hal yang sama dalam satu pesan. Suaranya cukup sekali.
  const played = new Set<string>();
  for (const event of events) {
    switch (event.t) {
      case "buka":
        play("buka");
        if (event.kind === "murni") {
          duckMusic(3);
          play("murni", 0.35);
          navigator.vibrate?.([40, 60, 40, 60, 120]);
          celebrate("MURNI", `${event.name} dapat 7 kartu tanpa raja`, true);
        } else if (event.kind === "pas30") {
          duckMusic(2);
          play("pas30", 0.35);
          celebrate("30", `${event.name} pas 30`, false);
        }
        break;
      case "koin":
        play("koin", 0.1);
        flyCoins(root, event.from, event.to);
        break;
      case "hasil": {
        // Kartu istimewa punya lagunya sendiri, jadi lagu menang tidak ditumpuk.
        const special = events.some((e) => e.t === "buka" && (e.kind === "murni" || e.kind === "pas30"));
        if (!special) play(event.delta > 0 ? "menang" : "kalah", 0.45);
        break;
      }
      default:
        if (!played.has(event.t)) play(event.t);
        played.add(event.t);
    }
  }
}

function showHome(): void {
  view = null;
  setMusic(false);
  root.replaceChildren(
    renderHome({
      invitedTo: new URLSearchParams(location.search).get("room")?.toUpperCase().slice(0, 4) || null,
      lastRoom: client.lastRoom,
      onEnter: (message) => client.enter(message),
      onRejoin: () => client.rejoinLast(),
    }),
  );
}

function tick(): void {
  if (!view?.durationMs) return;
  const left = Math.max(0, deadline - performance.now());
  const bar = root.querySelector<HTMLElement>("[data-timer-bar]");
  const text = root.querySelector<HTMLElement>("[data-timer-text]");
  if (bar) bar.style.transform = `scaleX(${left / view.durationMs})`;
  if (text) {
    const second = Math.ceil(left / 1000);
    text.textContent = String(second);
    text.classList.toggle("urgent", second <= 5);
    if (second !== lastSecond && second > 0 && second <= 5 && isYourMove(view)) play("detik");
    lastSecond = second;
  }
}
setInterval(tick, 200);

async function share(): Promise<void> {
  if (!view) return;
  const url = `${client.lanUrl ?? location.origin}/?room=${view.code}`;
  if (navigator.share) {
    await navigator.share({ title: "SANGGOM", text: `Main SANGGOM yuk, kode room ${view.code}`, url }).catch(() => {});
    return;
  }
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    // Lewat http di Wi-Fi rumah, clipboard modern tidak tersedia.
    const field = el("textarea", { class: "sr" }, url) as HTMLTextAreaElement;
    document.body.append(field);
    field.select();
    document.execCommand("copy");
    field.remove();
  }
  toast(`Link disalin: ${url}`);
}

addEventListener("resize", () => view && moveLight(root, view));
for (const type of ["pointerdown", "keydown"]) document.addEventListener(type, unlockSound, { capture: true, passive: true });

document.addEventListener("click", (event) => {
  const target = (event.target as Element).closest<HTMLElement>("[data-act]");
  if (!target || target.hasAttribute("disabled")) return;
  const arg = target.dataset.arg ?? "";
  switch (target.dataset.act) {
    case "rules":
      return rulesDialog();
    case "share":
      return void share();
    case "sound":
      return soundDialog(() => {
        setMusic(view !== null);
        paint();
      });
    case "install":
      return void askInstall().then((shown) => shown || installDialog());
    case "forget":
      client.leave();
      return showHome();
    case "leave": {
      const isHost = view?.host === view?.you;
      const alone = isHost && view?.seats.every((s) => s.bot || s.id === view?.you);
      return confirmDialog(
        alone ? "Berhenti main?" : "Keluar dari room?",
        alone
          ? "Permainan ini berakhir dan koinmu tidak disimpan."
          : isHost
            ? "Kamu yang membuat room ini, jadi room ditutup untuk semua orang."
            : "Kursi dan koinmu di room ini akan hilang.",
        "Keluar",
        () => {
          client.leave();
          history.replaceState(null, "", "/");
          showHome();
        },
      );
    }
    case "draw":
      if (performance.now() - lastDraw < DRAW_PAUSE_MS) return;
      lastDraw = performance.now();
      return void client.send({ t: "draw" });
    case "pick":
      return void client.send({ t: "pick", portion: Number(arg) });
    case "refill":
    case "removeBot":
      return void client.send({ t: target.dataset.act, id: arg });
    case "stand":
      // Tombol Sudah muncul di tempat yang sama dengan Ambil kartu saat nilai sudah 30 atau lebih.
      if (performance.now() - lastDraw < DRAW_PAUSE_MS) return;
      return void client.send({ t: "stand" });
    case "start":
    case "addBot":
    case "reveal":
    case "resetCoins":
      return void client.send({ t: target.dataset.act });
  }
});

if (client.roomCode) {
  root.replaceChildren(renderResuming(client.roomCode));
  client.connect();
} else {
  showHome();
}
