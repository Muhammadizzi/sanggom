# Aturan SANGGOM

Dokumen ini adalah acuan utama logika game. Kalau aturan berubah, ubah di sini dulu, baru kodenya.
Bagian yang ditandai *(keputusan teknis)* tidak berasal dari aturan asli, tapi ditentukan saat pembuatan game online.

## 1. Gambaran umum

- Mirip adu besar angka: kumpulkan kartu sampai nilainya sedekat mungkin ke **30**, tidak boleh lewat.
- Satu **bandar** (pembuat room, atau bot kalau pembuatnya memilih jadi pemain; tetap sepanjang permainan) melawan 1 sampai 5 **pemain**. Maksimal 6 orang termasuk bandar.
- Tiap pemain diadu dengan bandar, bukan dengan pemain lain.
- Pemain boleh bekerja sama: mereka saling melihat isi kartu. Bandar tidak bisa melihat kartu pemain, dan pemain tidak bisa melihat kartu bandar. Tukar kartu tidak boleh.

## 2. Nilai kartu (52 kartu, tanpa joker)

| Kartu | Nilai |
|---|---|
| As | 1 |
| 2 ("poker") sampai 10 | sesuai angkanya |
| J, Q, K ("raja") | 10 |

## 3. Alur satu ronde

1. Kartu dikocok, lalu dibagi menjadi porsi berisi 3 kartu, sebanyak jumlah orang (termasuk bandar).
2. Pemain memilih porsi yang masih tertutup. Siapa cepat dia dapat.
3. Setelah semua pemain memilih, bandar mendapat porsi terakhir.
4. Giliran dimulai dari bandar, lalu pemain 1, pemain 2, dan seterusnya searah jarum jam.
5. Saat giliran: ambil kartu dari tumpukan tengah berkali-kali, atau bilang "sudah". Setelah "sudah", tidak boleh ambil lagi.
6. Maksimal 7 kartu di tangan. Pada kartu ke-7, otomatis "sudah".
7. Setelah semua "sudah", bandar membuka kartu lebih dulu, lalu para pemain bergantian.

Orang yang lewat 30 tidak diumumkan. Baru ketahuan saat kartu dibuka.

## 4. Jenis hasil, dari tertinggi

| Hasil | Syarat | Bayaran |
|---|---|---|
| Murni | 7 kartu, tanpa J/Q/K, total 30 atau kurang | x3 |
| Pas 30 | total tepat 30, bukan murni | x2 |
| Biasa | total di bawah 30 | x1 |
| Lewat 30 | total di atas 30 | - |

## 5. Menang dan bayaran

- Yang hasilnya lebih tinggi menang. **Kalau sama, bandar menang**, termasuk sama-sama lewat 30, sama-sama pas 30, dan sama-sama murni.
- Bayaran mengikuti hasil **pemenang**: biasa x1, pas 30 x2, murni x3.
- Bandar menang dengan pas 30: semua yang kalah bayar x2. Bandar murni: semua pemain bayar x3.
- Bandar pas 30 tetap kalah dari pemain yang murni, dan membayar x3.
- Sama-sama lewat 30: pemain bayar x1.

Contoh dengan bandar 28:

| Pemain | Kartu | Hasil |
|---|---|---|
| 1 | 34 | bayar x1 |
| 2 | 28 | bayar x1 |
| 3 | 30 | dapat x2 |
| 4 | murni | dapat x3 |

## 6. Koin

- Koin hanya untuk skor. Tidak bisa dibeli, ditukar, atau diuangkan.
- Saat membuat room, bandar menentukan nilai x1, koin awal bandar, dan koin awal pemain.
- Urutan pembayaran: semua yang kalah bayar bandar dulu, lalu bandar membayar yang menang searah jarum jam.
- *(keputusan teknis)* Kalau koin kurang, bayar sebanyak yang tersisa.
- *(keputusan teknis)* Pemain yang koinnya habis menonton sampai bandar mengisi ulang koinnya. Kalau bandar yang habis, semua koin diulang dari awal.

## 7. Batas waktu

- Memilih porsi: 30 detik. Lewat dari itu, diberi porsi acak.
- Giliran: 30 detik, lalu otomatis "sudah". *(keputusan teknis)* Hitungan diulang tiap kali mengambil kartu.
- *(keputusan teknis)* Bandar membuka kartu: 15 detik, lalu terbuka otomatis.

## 8. Bot *(keputusan teknis)*

- Mode **lawan bot**: pilih jadi pemain atau bandar, dengan 1 sampai 5 bot. Kalau jadi pemain, satu bot menjadi bandar dan sisanya satu tim.
- Di room biasa, pembuat room bisa mengisi kursi kosong dengan bot sebelum ronde pertama.
- Bot mengikuti semua aturan yang sama, dan hanya memakai informasi yang boleh dilihat orang di posisinya.
- Kalau room penuh dan ada orang masuk, satu bot (bukan bandar) mengalah untuknya.
- Pembuat room yang memulai ronde, mengisi koin, dan mengatur bot, walaupun bandarnya bot.
- Bot pemain yang koinnya habis mengisi sendiri. Kalau bandar bot habis, semua koin diulang dari awal.

## 9. Kasus khusus *(keputusan teknis)*

- Total sudah 30 atau lebih: tidak bisa ambil kartu lagi, tapi tetap harus menekan "sudah" supaya orang lain tidak tahu.
- Tumpukan tidak mungkin habis: 6 orang x 7 kartu = 42 dari 52 kartu.
- Masuk room di tengah ronde: ikut mulai ronde berikutnya.
- Koneksi putus: kursinya disimpan, dan gilirannya ikut batas waktu biasa.
- Pembuat room keluar, atau terputus lebih dari 15 menit: room ditutup.
