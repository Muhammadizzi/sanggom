# SANGGOM

Game kartu online untuk HP: satu bandar melawan 1 sampai 5 pemain, target nilai 30.
TypeScript, Vite, dan server WebSocket (`ws`). Tanpa framework UI, murni DOM.

## Perintah

- `npm install`: pasang dependency (sekali saja)
- `npm run dev`: tampilan dan server game sekaligus di http://localhost:5173
- `npm test`: semua test (Vitest)
- `npm run typecheck`: cek tipe
- `npm run build` lalu `npm start`: versi produksi di port 3000 (atau `PORT`)

## Struktur

- `docs/RULES.md`: **sumber kebenaran aturan game**. Baca dulu sebelum mengubah logika.
- `src/core/`: kartu, deck, kocokan
- `src/game/hand.ts`: nilai kartu, pas 30, murni
- `src/game/settle.ts`: siapa menang dan berapa koin yang pindah
- `src/game/round.ts`: alur ronde (pilih, giliran, buka, selesai)
- `src/net/protocol.ts`: bentuk pesan antara HP dan server
- `src/net/client.ts`: koneksi WebSocket di browser, termasuk sambung ulang
- `src/ui/`: tampilan (`home.ts` halaman awal, `room.ts` lobby dan meja, `dialogs.ts`)
- `src/styles/main.css`: semua gaya
- `server/room.ts`: satu room (kursi, koin, batas waktu, `viewFor`)
- `server/attach.ts`: WebSocket, daftar room, pemeriksaan pesan masuk
- `server/index.ts`: server produksi
- `tests/`: test Vitest

## Aturan kerja

- **Kartu bandar tidak boleh terkirim ke pemain sebelum dibuka, dan kartu pemain tidak boleh terkirim ke bandar.** Semua data keluar lewat `Room.viewFor`. Kalau menambah field di sana, pastikan tidak membocorkan kartu atau tanda "lewat 30".
- Server yang menentukan semuanya. Tampilan hanya mengirim niat (`draw`, `stand`, `pick`) dan menggambar `RoomView`.
- `src/game` dan `src/core` tanpa DOM, tanpa jaringan, tanpa jam. Fungsinya mengembalikan state baru.
- Keacakan lewat parameter `rng`, jangan panggil `Math.random()` di logika game.
- Koin hanya angka virtual. Jangan tambahkan isi saldo, penarikan, atau pembayaran uang asli.
- Tampilan dirancang untuk HP portrait dulu. Cek di 360x640 dan 390x664 (Safari iPhone).
- `morph` di `src/ui/dom.ts` mempertahankan elemen lama. Beri `data-key` pada elemen daftar supaya animasinya benar, dan pakai `data-act` untuk tombol, bukan `addEventListener`.
- Setiap perubahan aturan: ubah `docs/RULES.md`, kode, dan test-nya bersama-sama.
- Jalankan `npm test` dan `npm run typecheck` sebelum menganggap pekerjaan selesai.
- Komentar dan teks UI memakai bahasa Indonesia.
