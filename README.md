# SANGGOM

Game kartu online untuk HP. Satu bandar melawan sampai 5 pemain, kumpulkan kartu sampai nilainya 30.
Aturan lengkap ada di [docs/RULES.md](docs/RULES.md).

## Menjalankan di laptop

Butuh [Node.js](https://nodejs.org) versi 22.19 atau lebih baru (cek dengan `node -v`).

```bash
npm install
npm run dev
```

Buka http://localhost:5173.

## Main dari HP di Wi-Fi yang sama

1. Jalankan `npm run dev` di laptop. Kalau Windows Firewall bertanya, izinkan untuk jaringan privat.
2. Di terminal ada alamat **Network**, misalnya `http://192.168.1.5:5173`. Buka alamat itu di HP.
3. Bandar membuat room, lalu menekan **Bagikan link**.

## Coba sendirian

Buka beberapa tab di browser laptop. Tiap tab dianggap orang yang berbeda.

## Gambar link dan ikon

`public/og.jpg` (gambar saat link dibagikan) dan ikon aplikasi dibuat dari `art/og.html` dan `art/icon.html`.
Kalau tampilannya mau diubah: jalankan `npm run dev`, buka http://localhost:5173/art/og.html, lalu ambil
screenshot seukuran halamannya (1200x630 untuk gambar link, 512x512 untuk ikon).

## Main lewat internet (Cloudflare Workers, gratis)

Pengaturannya sudah ada di `wrangler.jsonc`. Di dashboard Cloudflare: **Workers & Pages**, **Create application**,
hubungkan GitHub, lalu pilih repo ini.

| Kolom | Isi |
|---|---|
| Project name | `sanggom` (harus sama dengan `name` di `wrangler.jsonc`) |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |

Setelah itu, setiap perubahan yang masuk ke branch `main` otomatis dipasang.
Room disimpan, jadi permainan berlanjut walaupun server dijalankan ulang di tengah ronde.

## Server Node biasa

`npm run build` lalu `npm start` menjalankan game di port 3000, atau sesuai variabel `PORT`.
Di sini room hanya ada di memori, jadi hilang kalau server dimatikan.
