import "@fontsource/lilita-one/400.css";
import "@fontsource/barlow-semi-condensed/500.css";
import "@fontsource/barlow-semi-condensed/700.css";
import "./styles/main.css";
import { GameClient } from "./net/client";
import type { RoomView } from "./net/protocol";
import { confirmDialog, rulesDialog, toast } from "./ui/dialogs";
import { el, morph } from "./ui/dom";
import { renderHome, renderResuming } from "./ui/home";
import { renderRoom } from "./ui/room";

const root = document.getElementById("app")!;
/** Jeda setelah ambil kartu, supaya ketukan ganda tidak mengambil dua kartu. */
const DRAW_PAUSE_MS = 450;

let view: RoomView | null = null;
let online = true;
let deadline = 0;
let lastDraw = 0;

const client = new GameClient({
  onState(next) {
    const wasActive = isYourMove(view);
    const firstView = view === null;
    view = next;
    online = true;
    deadline = performance.now() + (next.remainingMs ?? 0);
    if (firstView) {
      root.replaceChildren();
      window.scrollTo(0, 0);
    }
    if (!wasActive && isYourMove(next)) navigator.vibrate?.(60);
    paint();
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
  tick();
}

function showHome(): void {
  view = null;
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
    text.textContent = String(Math.ceil(left / 1000));
    text.classList.toggle("urgent", left < 6000);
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

document.addEventListener("click", (event) => {
  const target = (event.target as Element).closest<HTMLElement>("[data-act]");
  if (!target || target.hasAttribute("disabled")) return;
  const arg = target.dataset.arg ?? "";
  switch (target.dataset.act) {
    case "rules":
      return rulesDialog();
    case "share":
      return void share();
    case "forget":
      client.leave();
      return showHome();
    case "leave": {
      const isBandar = view?.seats[0]?.id === view?.you;
      return confirmDialog(
        "Keluar dari room?",
        isBandar ? "Kamu bandar, jadi room ini ditutup untuk semua orang." : "Kursi dan koinmu di room ini akan hilang.",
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
      return void client.send({ t: "refill", id: arg });
    case "stand":
      // Tombol Sudah muncul di tempat yang sama dengan Ambil kartu saat nilai sudah 30 atau lebih.
      if (performance.now() - lastDraw < DRAW_PAUSE_MS) return;
      return void client.send({ t: "stand" });
    case "start":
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
