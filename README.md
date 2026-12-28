# SANGGOM

Game kartu online untuk HP. Satu bandar melawan sampai 5 pemain, kumpulkan kartu sampai nilainya 30.
Aturan lengkap ada di [docs/RULES.md](docs/RULES.md).

## Menjalankan di laptop

Butuh [Node.js](https://nodejs.org) versi 20.19 atau lebih baru (cek dengan `node -v`).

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

## Main lewat internet

Server-nya harus bisa menjalankan Node.js terus-menerus dan mendukung WebSocket.
Hosting halaman statis tidak cukup. Contoh pengaturan Web Service di Render:

| Kolom | Isi |
|---|---|
| Language | Node |
| Region | Singapore |
| Build Command | `npm install --include=dev && npm run build` |
| Start Command | `npm start` |

Port diambil dari variabel `PORT`, atau 3000 kalau tidak ada.
Room disimpan di memori, jadi semua room hilang kalau server dimatikan, tidur, atau dijalankan ulang.
