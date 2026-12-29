import { el } from "./dom";
import { setSound, soundSettings, type SoundSettings } from "./sound";

function open(content: HTMLElement[]): HTMLDialogElement {
  const dialog = el("dialog", { class: "sheet", tabindex: -1 }, ...content) as HTMLDialogElement;
  dialog.addEventListener("close", () => dialog.remove());
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog || (e.target as Element).closest("[data-close]")) dialog.close();
  });
  document.body.append(dialog);
  dialog.showModal();
  // Fokus ke dialognya, bukan ke tombol di bawah, supaya terbuka dari atas.
  dialog.focus();
  dialog.scrollTop = 0;
  return dialog;
}

export function confirmDialog(title: string, body: string, action: string, onConfirm: () => void): void {
  const yes = el("button", { class: "btn danger", "data-close": true }, action);
  yes.addEventListener("click", onConfirm);
  open([
    el("h2", {}, title),
    el("p", {}, body),
    el("div", { class: "actions" }, el("button", { class: "btn quiet", "data-close": true }, "Batal"), yes),
  ]);
}

export function rulesDialog(): void {
  const row = (a: string, b: string, c: string) =>
    el("tr", {}, el("th", { scope: "row" }, a), el("td", {}, b), el("td", { class: "num" }, c));
  open([
    el("h2", {}, "Aturan SANGGOM"),
    el("p", {}, "Kumpulkan kartu sampai nilainya sedekat mungkin ke 30, tapi jangan lewat. Semua pemain melawan bandar."),
    el("h3", {}, "Nilai kartu"),
    el("p", {}, "As bernilai 1. Kartu 2 sampai 10 sesuai angkanya. J, Q, dan K (raja) bernilai 10."),
    el("h3", {}, "Jalannya ronde"),
    el(
      "ol",
      {},
      el("li", {}, "Pemain berebut satu porsi isi 3 kartu. Bandar dapat porsi terakhir."),
      el("li", {}, "Bandar jalan dulu, lalu pemain bergantian. Ambil kartu sebanyak yang kamu mau, maksimal 7 di tangan."),
      el("li", {}, "Tekan Sudah kalau cukup. Setelah itu kamu tidak bisa ambil lagi."),
      el("li", {}, "Kalau semua sudah, bandar buka kartu duluan, lalu pemain satu per satu."),
    ),
    el("h3", {}, "Bayaran"),
    el(
      "table",
      {},
      row("Murni", "7 kartu tanpa raja, total 30 atau kurang", "x3"),
      row("Pas 30", "total tepat 30", "x2"),
      row("Biasa", "nilai lebih besar dari lawan", "x1"),
    ),
    el("p", {}, "Kalau hasilnya sama, bandar yang menang. Itu termasuk saat sama-sama lewat 30."),
    el("p", {}, "Pemain bisa saling melihat kartu. Kartu bandar tertutup sampai dibuka, dan bandar tidak bisa melihat kartu pemain."),
    el("p", {}, "Koin hanya untuk skor. Tidak bisa dibeli, ditukar, atau diuangkan."),
    el("div", { class: "actions" }, el("button", { class: "btn", "data-close": true }, "Tutup")),
  ]);
}

export function soundDialog(onChange: () => void): void {
  const toggle = (kind: keyof SoundSettings, label: string) => {
    const box = el("input", { type: "checkbox", role: "switch", checked: soundSettings()[kind] }) as HTMLInputElement;
    box.addEventListener("change", () => {
      setSound(kind, box.checked);
      onChange();
    });
    return el("label", { class: "switch" }, el("span", {}, label), box);
  };
  open([
    el("h2", {}, "Suara"),
    toggle("musik", "Musik"),
    toggle("efek", "Efek suara"),
    el("div", { class: "actions" }, el("button", { class: "btn", "data-close": true }, "Tutup")),
  ]);
}

export function installDialog(): void {
  open([
    el("h2", {}, "Pasang di layar HP"),
    el(
      "ol",
      {},
      el("li", {}, "Tekan tombol Bagikan di Safari (kotak dengan panah ke atas). Kalau tidak terlihat, buka menu titik tiga dulu."),
      el("li", {}, "Pilih Tambah ke Layar Utama."),
      el("li", {}, "Tekan Tambah. SANGGOM muncul seperti aplikasi biasa."),
    ),
    el("div", { class: "actions" }, el("button", { class: "btn", "data-close": true }, "Tutup")),
  ]);
}

export function toast(message: string): void {
  document.querySelector(".toast")?.remove();
  const node = el("div", { class: "toast", role: "status" }, message);
  document.body.append(node);
  setTimeout(() => node.remove(), 3200);
}
