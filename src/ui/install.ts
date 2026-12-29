import { el } from "./dom";

/** Tombol "Pasang di layar HP". Android memberi jendela resmi, iPhone hanya bisa lewat menu Bagikan. */

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
}

let pending: InstallPrompt | null = null;
let onReady: (() => void) | null = null;

const installed = () =>
  matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
const isApple = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Mac") && navigator.maxTouchPoints > 1);

addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  pending = event as InstallPrompt;
  onReady?.();
});
addEventListener("appinstalled", () => {
  pending = null;
  document.querySelector("[data-act=install]")?.remove();
});

export function installButton(): HTMLElement | null {
  if (installed()) return null;
  const button = el(
    "button",
    { class: "link", type: "button", "data-act": "install", hidden: !pending && !isApple() },
    "Pasang di layar HP",
  );
  onReady = () => (button.hidden = false);
  return button;
}

/** true kalau jendela pemasangan sudah tampil, false kalau perlu petunjuk manual. */
export async function askInstall(): Promise<boolean> {
  if (!pending) return false;
  const prompt = pending;
  pending = null;
  await prompt.prompt();
  return true;
}
