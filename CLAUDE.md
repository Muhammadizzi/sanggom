# SANGGOM

Game kartu online untuk HP: satu bandar melawan 1 sampai 5 pemain, target nilai 30.
TypeScript, Vite, dan server WebSocket (`ws`). Tanpa framework UI, murni DOM.

## Perintah

- `npm install`: pasang dependency (sekali saja)
- `npm run dev`: tampilan dan server game sekaligus di http://localhost:5173
- `npm test`: semua test (Vitest)
- `npm run typecheck`: cek tipe
- `npm run build` lalu `npm start`: versi Node di port 3000 (atau `PORT`)
- `npm run build` lalu `npx wrangler dev`: versi Cloudflare di laptop

## Struktur

- `docs/RULES.md`: **sumber kebenaran aturan game**. Baca dulu sebelum mengubah logika.
- `src/core/`: kartu, deck, kocokan
- `src/game/hand.ts`: nilai kartu, pas 30, murni
- `src/game/settle.ts`: siapa menang dan berapa koin yang pindah
- `src/game/round.ts`: alur ronde (pilih, giliran, buka, selesai)
- `src/game/bot.ts`: cara berpikir bot dan nama-namanya
- `src/net/protocol.ts`: bentuk pesan antara HP dan server
- `src/net/client.ts`: koneksi WebSocket di browser, termasuk sambung ulang
- `src/ui/`: tampilan
  - `home.ts` halaman awal, `room.ts` lobby dan meja, `dialogs.ts`, `install.ts` tombol pasang di HP
  - `cards.ts` gambar kartu, `avatar.ts` karakter hewan dan ekspresinya
  - `events.ts` menyimpulkan kejadian dari dua `RoomView` berurutan, dipakai oleh `sound.ts` dan `motion.ts`
  - `music.ts` musik latar lofi orisinal, disusun langsung oleh browser
- `art/`: sumber gambar link (`public/og.jpg`) dan ikon
- `src/styles/main.css`: semua gaya
- `server/room.ts`: satu room (kursi, koin, batas waktu, `viewFor`)
- `server/hub.ts`: daftar room, pemeriksaan pesan masuk, ping. Tidak bergantung pada Node atau Cloudflare
- `server/worker.ts`: Cloudflare Workers, tempat game ini dipasang (satu Durable Object, room disimpan)
- `server/attach.ts` dan `server/index.ts`: server Node untuk `npm run dev` dan `npm start`
- `tests/`: test Vitest

## Aturan kerja

- **Kartu bandar tidak boleh terkirim ke pemain sebelum dibuka, dan kartu pemain tidak boleh terkirim ke bandar.** Semua data keluar lewat `Room.viewFor`. Kalau menambah field di sana, pastikan tidak membocorkan kartu atau tanda "lewat 30".
- **Bot tidak boleh curang.** `wantsCard` hanya menerima `RoomView` dari `viewFor` milik bot itu. Jangan pernah memberinya `Round` atau isi tumpukan.
- Pembuat room (`view.host`) dan bandar (`seats[0]`) bisa orang yang berbeda, karena bandar bisa bot.
- Server yang menentukan semuanya. Tampilan hanya mengirim niat (`draw`, `stand`, `pick`) dan menggambar `RoomView`.
- `src/game` dan `src/core` tanpa DOM, tanpa jaringan, tanpa jam. Fungsinya mengembalikan state baru.
- `server/hub.ts` dan `server/room.ts` harus jalan di Node dan Cloudflare: jangan impor modul `node:`.
- Field baru di `Room` yang harus bertahan saat server dijalankan ulang wajib ikut di `snapshot` dan `restore`.
- Keacakan lewat parameter `rng`, jangan panggil `Math.random()` di logika game.
- **Suara, animasi, dan ekspresi karakter tidak boleh membocorkan isi kartu.** Contoh: jangan beri suara khusus saat seseorang lewat 30 sebelum kartunya dibuka.
- Tema visual dan suara: main kartu malam-malam di pos ronda (lampu, tikar, kentongan, gamelan, musik lofi santai). Efek baru harus cocok dengan tema itu.
- Jangan masukkan lagu orang lain tanpa izin tertulis untuk dipakai di game. Tulisan "DMCA-free" biasanya hanya untuk streaming dan video.
- Animasi harus mati saat `prefers-reduced-motion`, dan tidak boleh jadi satu-satunya cara menyampaikan informasi.
- `svg()` di `dom.ts` hanya untuk teks tetap di kode, jangan pernah diisi data dari pemain.
- Koin hanya angka virtual. Jangan tambahkan isi saldo, penarikan, atau pembayaran uang asli.
- Tampilan dirancang untuk HP portrait dulu. Cek di 360x640 dan 390x664 (Safari iPhone).
- `morph` di `src/ui/dom.ts` mempertahankan elemen lama. Beri `data-key` pada elemen daftar supaya animasinya benar, dan pakai `data-act` untuk tombol, bukan `addEventListener`.
- Setiap perubahan aturan: ubah `docs/RULES.md`, kode, dan test-nya bersama-sama.
- Jalankan `npm test` dan `npm run typecheck` sebelum menganggap pekerjaan selesai.
- Komentar dan teks UI memakai bahasa Indonesia.
