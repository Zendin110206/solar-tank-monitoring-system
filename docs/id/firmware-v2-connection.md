# Firmware v2: sambungan aman dan masalah jaringan

[English](../firmware-v2-connection.md) | **Bahasa Indonesia**

> **Dicocokkan dengan kode firmware v2 (versi program 2.3.0, branch `dev`) pada 23 Desember 2026.** [Firmware v2](firmware-v2.md) adalah halaman utamanya. Di sana juga tertulis apa yang sudah terbukti di alat sungguhan.

Halaman ini menjelaskan bagaimana alat memastikan bahwa ia berbicara dengan server FTM yang sebenarnya, berapa memori yang dibutuhkan, dan apa yang dilakukannya saat jaringan bermasalah.

## Pemeriksaan sertifikat server (TLS)

TLS adalah lapisan yang mengenkripsi kiriman `https://`. Enkripsi saja belum cukup: alat juga
harus yakin lawan bicaranya server FTM, bukan server palsu yang dipasang orang di jaringan
lokasi. Tanpa pemeriksaan itu, server palsu bisa menerima bacaan sekaligus kunci perangkat.

Setiap kali tersambung ke alamat `https://`, v2 memeriksa tiga hal:

1. **Rantai sertifikat** server berujung di salah satu sertifikat akar (root CA, penerbit
   sertifikat tingkat teratas) di `trust_anchors.h`.
2. **Nama server** di sertifikat cocok dengan nama di alamat server.
3. **Tanggal**: semua sertifikat dalam rantai masih berlaku menurut jam alat.

Bila salah satu gagal, kiriman dibatalkan dan dicoba lagi nanti sesuai aturan kirim. Tidak ada
jalan pintas ke koneksi tanpa pemeriksaan, kecuali firmware sengaja dikompilasi dengan saklar
lab (lihat di bawah).

Yang dipercaya adalah **sertifikat akar**, bukan sertifikat server. Sertifikat server diganti
setiap beberapa bulan. Bila alat memegang sertifikat server (atau sidik jarinya), alat akan
berhenti mengirim setiap kali server memperbarui sertifikatnya.

### Sertifikat akar yang dipercaya

| Sertifikat akar | Pemilik                                          | Kunci       | Berlaku sampai    | Dipakai untuk                                                                                        |
| --------------- | ------------------------------------------------ | ----------- | ----------------- | ---------------------------------------------------------------------------------------------------- |
| ISRG Root X2    | Internet Security Research Group (Let's Encrypt) | ECDSA P-384 | 17 September 2040 | Tunnel HTTPS backend PC: sertifikat Let's Encrypt berkunci ECDSA, rantai bawaannya melewati akar ini |
| ISRG Root YE    | Internet Security Research Group (Let's Encrypt) | ECDSA P-384 | 2 September 2045  | Penerbit langsung perantara Let's Encrypt yang aktif (YE1, YE2); tetap cocok bila rantai dipendekkan |
| GTS Root R1     | Google Trust Services                            | RSA 4096    | 22 Juni 2036      | Alamat `*.vercel.app` (perantara WR1)                                                                |

Daftar ini dicek per Desember 2026 dari sumber publik: halaman rantai sertifikat Let's Encrypt,
repositori Google Trust Services, dan log Certificate Transparency (catatan publik semua
sertifikat yang diterbitkan). Isi setiap sertifikat disalin apa adanya dari penerbitnya, dengan
sidik jari SHA-256 di komentar `trust_anchors.h`.

Daftarnya sengaja kecil, karena setiap sertifikat akar memakai RAM alat: sekitar 0,7 KB untuk
kunci ECDSA dan 2 KB untuk kunci RSA 4096. ISRG Root X1, ISRG Root YR, dan GTS Root R4 tidak
dimasukkan karena tidak dipakai alamat server FTM saat ini.

Bila alamat server pindah (misalnya ke domain tetap) dan sertifikatnya dari penerbit lain, daftar
ini harus ditinjau dan firmware dipasang ulang **sebelum** alamat lama dimatikan.

### Jam alat

Sertifikat punya tanggal berlaku, jadi pemeriksaan butuh jam yang benar. Jam ESP8266 mulai dari
1 Januari 1970 setiap kali menyala, lalu disetel lewat NTP (layanan waktu di internet) setelah
Wi-Fi tersambung.

- Jam dianggap benar bila sudah lewat `SOLARTANK_CLOCK_MIN_EPOCH` (bawaan 1 Desember 2026).
- Selama jam belum benar, bacaan **tidak dikirim** lewat `https://`. Pengukuran tetap jalan,
  dan kiriman BOOT atau CHANGE yang tertunda tetap menunggu. Serial mencetak
  `Kirim ditahan: jam alat belum disetel lewat NTP ...`.
- Begitu jam benar, kiriman yang tertunda dikirim dengan angka terbaru. Lihat keadaan (h) di
  [tabel simulasi](firmware-v2-tests.md).

### Ukuran buffer TLS dan memori

TLS mengirim data dalam "rekaman" (potongan). Alat harus bisa menampung satu rekaman utuh dari
server. Sebagian server mau memakai rekaman kecil bila diminta (MFLN, _Maximum Fragment Length
Negotiation_). Dengan server seperti itu buffer terima 512 B cukup. Server lain, misalnya yang
memakai pustaka TLS bahasa Go (umum di layanan tunnel HTTPS), tidak mendukung MFLN. Rekaman
terbesarnya biasanya yang berisi rantai sertifikat, sekitar 3 sampai 5 KB; yang terbesar yang
pernah terukur 4.740 B. Untuk server seperti itu v2 memakai buffer terima 6 KB.

v1 selalu memakai 512 B, sehingga hanya cocok untuk server yang mendukung rekaman kecil. v2
menanyakannya sekali ke setiap alamat server (satu koneksi singkat), lalu memakai 512 B atau
6 KB. Jawabannya ditanyakan ulang bila kiriman gagal.

**Bila satu rekaman tidak muat.** Bila server mengirim rekaman yang lebih besar dari buffer,
sambungannya gagal dan serial menuliskannya. Percobaan berikutnya memakai buffer setingkat lebih
besar: 512 B, lalu 6 KB, lalu 16 KB, yaitu rekaman terbesar yang diizinkan TLS. Bila memorinya
tidak cukup untuk 16 KB tiga kali berturut-turut, alat kembali ke 6 KB, jadi satu rekaman besar
tidak bisa membuatnya diam selamanya. Semua ini mengikuti jarak percobaan yang biasa, jadi alat
tidak mengulang apa pun tanpa jeda. Selama butuh 16 KB, alat menolak pembaruan program (`heap`),
karena keduanya tidak muat bersamaan.

Kehabisan memori di tengah persiapan TLS bisa menghentikan alat. Karena itu v2:

- memesan tumpukan kedua pustaka TLS (6.200 B) sekali saat menyala, saat memori masih lega;
- sebelum setiap koneksi, memeriksa bahwa blok memori terbesar cukup untuk buffer terima dan
  sisa memori cukup untuk seluruh kebutuhan TLS ditambah cadangan 4.096 B. Bila tidak, kiriman
  ditahan dan dicoba lagi nanti;
- mencetak memori bebas, blok terbesar, dan pemakaian tumpukan TLS sebelum dan sesudah setiap
  koneksi, supaya angkanya bisa diukur di alat.

| Kebutuhan satu koneksi (perkiraan dari ukuran struktur di core ESP8266 3.1.2) | Server dengan rekaman kecil | Server tanpa rekaman kecil | Server yang mengirim rekaman sangat besar |
| ----------------------------------------------------------------------------- | --------------------------: | -------------------------: | ----------------------------------------: |
| Buffer terima (termasuk tambahan protokol)                                    |                       837 B |                    6.469 B |                                  16.709 B |
| Buffer kirim (termasuk tambahan protokol)                                     |                       597 B |                      597 B |                                     597 B |
| Konteks TLS dan pemeriksa sertifikat                                          |                     6.472 B |                    6.472 B |                                   6.472 B |
| Cadangan wajib                                                                |                     4.096 B |                    4.096 B |                                   4.096 B |
| **Memori bebas minimal sebelum koneksi**                                      |                **12.002 B** |               **17.634 B** |                              **27.874 B** |

Yang dipesan sekali saat menyala dan tidak dilepas: tumpukan TLS 6.200 B dan daftar sertifikat
akar (sekitar 3,5 KB). Memori bebas yang sebenarnya hanya bisa diukur di alat: lihat baris
`Memori setelah persiapan` dan `Memori sebelum TLS` di serial.

### Saklar lab dan `http://`

- **`SOLARTANK_TLS_INSECURE_LAB 1`** mematikan pemeriksaan sertifikat untuk uji di lab dengan
  server buatan sendiri. Bawaannya 0 dan konfigurasi contoh tidak menyalakannya.
  `pnpm firmware:compile` menolak konfigurasi yang menyalakannya kecuali dijalankan dengan
  `--izinkan-tls-lab`. Kompilator memberi peringatan, alat mencetak peringatan besar saat menyala,
  dan setiap kiriman diberi peringatan. Mode ini tidak menunggu jam.
- **`http://`** (tanpa enkripsi) tetap bisa dipakai untuk server uji di lab, misalnya backend
  lokal di komputer pengembang. Setiap kiriman diberi peringatan. Jangan dipakai untuk alat
  lapangan, karena kunci perangkat ikut terkirim tanpa enkripsi.

### Pesan serial yang berkaitan

| Pesan                                                                                                       | Artinya                                                                                                    |
| ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `Sertifikat akar dimuat: 3 dari 3`                                                                          | Daftar sertifikat akar siap (saat menyala)                                                                 |
| `Kirim ditahan: jam alat belum disetel lewat NTP ...`                                                       | Menunggu NTP; dicoba lagi pada pengukuran berikutnya                                                       |
| `Server ... mendukung rekaman TLS kecil: buffer terima 512 B` / `tidak mendukung ...: buffer terima 6144 B` | Hasil tanya ukuran rekaman, dengan besar buffer terimanya                                                  |
| `Rekaman TLS server tidak muat di buffer ...`                                                               | Server mengirim rekaman yang lebih besar dari buffer; percobaan berikutnya memakai buffer yang lebih besar |
| `Memori sebelum TLS: bebas ... B, blok terbesar ... B`                                                      | Angka memori untuk uji meja                                                                                |
| `Kirim ditahan: memori tidak cukup untuk TLS ...`                                                           | Koneksi tidak dimulai supaya alat tidak berhenti                                                           |
| `TLS gagal (kode 62) ...` / `Artinya: sertifikat server tidak berujung ...`                                 | Sertifikat server tidak dipercaya: bisa server palsu, atau daftar akar usang                               |
| `TLS gagal (kode 56) ...`                                                                                   | Nama server tidak cocok dengan sertifikatnya                                                               |
| `TLS gagal (kode 54) ...`                                                                                   | Sertifikat di luar masa berlaku, atau jam alat salah                                                       |
| `PERINGATAN: kiriman ini memakai ...`                                                                       | Mode lab atau `http://` sedang dipakai                                                                     |

## Saat jaringan bermasalah

Di v1, dan di v2 yang pertama, satu kiriman bisa menahan alat cukup lama: Wi-Fi ditunggu sampai 15 detik, lalu ada tiga percobaan beruntun dengan jeda 1,2, 2,4, dan 3,6 detik, dan setiap langkah HTTP/TLS boleh menunggu 15 detik. Saat server mati, satu siklus bisa memakan lebih dari satu menit, sehingga beberapa jadwal ukur 20 detik terlewat. Sejak 20 Desember 2026 aturan v2 adalah:

1. **Jadwal ukur tetap.** Pengukuran dilakukan pada 0, 20, 40, 60 detik, dan seterusnya sejak
   pengukuran pertama. Pengukuran yang sempat terlambat tidak menggeser jadwal berikutnya.
2. **Satu operasi jaringan per siklus.** Tepat setelah mengukur, alat memakai jaringan paling
   banyak sekali: satu percobaan kirim, atau satu kali menanyakan ukuran rekaman TLS ke server.
   Tidak ada lagi percobaan beruntun di dalam satu siklus.
3. **Setiap langkah dibatasi waktu** (tabel di bawah).
4. **Operasi hanya dimulai bila muat.** Operasi jaringan dimulai hanya bila, walau berjalan
   sampai batasnya, pengukuran berikutnya tidak lebih terlambat dari angka terburuk di bawah.
   Siklus yang pengukurannya sudah terlambat tidak memakai jaringan, jadi keterlambatan tidak
   bisa menumpuk.
5. **Percobaan ulang pindah ke siklus berikutnya** dengan jarak yang makin panjang: 1, 2, 4,
   lalu paling jauh 6 siklus (sama dengan interval tanda hidup, 2 menit). Kiriman sukses
   mengembalikan jaraknya ke setiap siklus.
6. **Wi-Fi tidak pernah ditunggu** setelah alat menyala. Bila putus, alat memulai sambung ulang
   tanpa menunggu, paling sering tiap 30 detik, dan pengukuran tetap berjalan.
7. **Ukuran rekaman TLS ditanyakan saat menyala**, sebelum pengukuran pertama. Bila perlu
   ditanyakan lagi (setelah kiriman gagal), pertanyaan itu memakai satu siklus dan bacaan dikirim
   di siklus berikutnya.
8. **Alat mencoba alamat server yang lain** bila alamat yang sekarang gagal dua kali berturut-turut
   ([Beberapa alamat untuk satu server](#beberapa-alamat-untuk-satu-server)).

| Langkah                                       | Batas                   | Dari mana                                                                               |
| --------------------------------------------- | ----------------------- | --------------------------------------------------------------------------------------- |
| Mencari alamat IP server (DNS)                | 2 s                     | `SOLARTANK_DNS_TIMEOUT_MS`; saat menyala, tiap satu jam, dan setelah semua alamat gagal |
| Sambung TCP                                   | 5 s                     | `SOLARTANK_HTTP_STEP_TIMEOUT_MS`                                                        |
| Jabat tangan TLS (memeriksa sertifikat)       | 15 s                    | batas tetap core ESP8266 3.1.2                                                          |
| Mengirim permintaan                           | 5 s                     | `SOLARTANK_HTTP_STEP_TIMEOUT_MS`, tetapi paling sedikit 5 s (tetap di core)             |
| Menunggu jawaban (jeda tanpa data)            | 5 s                     | `SOLARTANK_HTTP_STEP_TIMEOUT_MS`                                                        |
| Membaca isi jawaban                           | 5 s                     | sama                                                                                    |
| Tanya ukuran rekaman TLS                      | 5 s sambung + 5 s jawab | batas tetap fungsi bawaan core ESP8266 3.1.2                                            |
| Sambung ulang Wi-Fi                           | tidak ditunggu          | `SOLARTANK_WIFI_RETRY_INTERVAL_MS`                                                      |
| Menyala (Wi-Fi dan NTP, sebelum ukur pertama) | 15 s + 5 s              | batas tetap di program                                                                  |

Dengan nilai bawaan:

- Satu percobaan kirim paling lama **37 detik** (2 + 5 + 15 + 5 + 5 + 5), dan itu hanya terjadi bila
  server menahan **setiap** langkah hampir sampai batasnya. Server yang berhenti menjawab hanya
  menahan satu langkah: 5 detik bila tidak menerima sambungan, dan 15 detik bila diam di tengah
  jabat tangan TLS.
- Tanya ukuran rekaman TLS paling lama **12 detik**.
- Karena itu pengukuran paling lama **terlambat 17,3 detik** (37 detik dikurangi sisa waktu siklus
  19,7 detik), dan dengan pengukuran tiap 20 detik tidak ada yang terlewat. Angka ini dicetak oleh
  `SHOW`. Dengan interval ukur yang lebih pendek, server yang sangat lambat bisa membuat alat
  melewatkan pengukuran.
- Selama satu operasi berjalan, OTA, halaman lokal, dan perintah serial menunggu (paling lama
  37 detik, biasanya sekitar 5 sampai 10 detik).

**Kenapa batas jabat tangannya lebih panjang.** Sampai versi 2.2.0 halaman ini menulis bahwa setiap langkah dibatasi 5 detik. Itu keliru untuk dua langkah: core ESP8266 memakai batasnya sendiri, 15 detik, untuk sambungan TCP dan untuk jabat tangan, dan pengaturan kita tidak sampai ke sana. Alat di uji butuh sekitar 5 sampai 10 detik untuk satu operasi lengkap (dibaca dari waktu datangnya permintaan), jadi batas 5 detik yang sungguhan akan terlalu pendek. Sekarang sambungan TCP benar-benar dibatasi 5 detik, dan 15 detik untuk jabat tangan ikut dihitung.

Harga yang dibayar: server yang butuh **lebih dari 5 detik** untuk menjawab setelah jabat tangan dianggap gagal, padahal v1 masih menunggunya sampai 15 detik. Bila server punya alamat lain, alat lalu mencoba alamat itu. Serial mencetak `Jabat tangan TLS: ... ms` dan `Operasi jaringan selesai dalam ... ms` untuk setiap operasi, supaya keduanya bisa diukur di uji meja.

**Kenapa batas menunggu jawaban tetap 5 detik.** Pada 22 Desember 2026 jawaban server uji diukur dari komputer tiap menit selama lebih dari enam jam. Pada alamat yang lebih lambat dari dua alamatnya, setengah dari jawabannya datang dalam 1,7 detik dan 13% butuh lebih dari 5 detik; yang paling lambat 18 detik. Simulasi memakai angka itu:

| Batas tiap langkah HTTP | Kiriman per hari dengan jawaban selambat itu | Waktu terlama tanpa bacaan | Pengukuran terlambat paling lama | Pengukuran yang terlewat dalam satu jam bila server menahan setiap langkah |
| ----------------------- | -------------------------------------------: | -------------------------: | -------------------------------: | -------------------------------------------------------------------------: |
| 5 detik (sekarang)      |                                          677 |                  2,7 menit |                       17,3 detik |                                                                          0 |
| 8 detik                 |                                          718 |                  2,7 menit |                       29,3 detik |                                                                         34 |

Batas yang lebih panjang menyelamatkan beberapa tanda hidup saat server lambat, tetapi bisa membuat pengukuran terlewat. Kiriman yang gagal diulang di siklus berikutnya, jadi waktu terlama tanpa bacaan tetap sama. Dengan pengukuran tiap 20 detik, 5,6 detik adalah batas tertinggi yang tidak pernah melewatkan pengukuran.

**Frekuensi CPU.** Pilihan bawaan 80 MHz sudah benar; tidak ada yang perlu dipilih. Dengan program yang dikompilasi untuk 160 MHz, satu operasi alat di uji tetap butuh lebih dari 5 detik, jadi sebagian besar waktunya dipakai menunggu jaringan. Program tidak pernah mengganti frekuensi saat berjalan: core ESP8266 menghitung panjang gema dengan frekuensi yang dipilih saat kompilasi, jadi penggantian di saat yang salah akan membuat setiap jarak salah. Yang masih harus diukur di alat dengan 80 MHz: jabat tangannya harus jauh di bawah 15 detik.

### Beberapa alamat untuk satu server

Satu nama server bisa menuju beberapa alamat IP. Ini biasa pada tunnel HTTPS. Pustaka ESP8266 hanya memberi salah satunya, dan banyak router selalu menjawab dengan urutan yang sama. Pada 22 Desember 2026 satu dari dua alamat server uji menerima sambungan tetapi tidak menjawab selama 94 menit. Alat terus menghubungi alamat itu dan diam selama itu juga, padahal alamat yang lain berfungsi.

Sejak versi 2.3.0 alat bertanya sendiri ke server DNS dan menyimpan **semua** alamat di jawabannya (paling banyak 4):

- Satu alamat dipakai selama ia berfungsi.
- Setelah 2 percobaan gagal berturut-turut, alat pindah ke alamat berikutnya. Server yang menjawab dengan kode galat bisa dijangkau, jadi itu tidak dihitung sebagai kegagalan alamatnya. Rekaman TLS yang terlalu besar atau memori yang kurang juga tidak dihitung.
- Setelah semua alamat gagal, alat bertanya lagi ke server DNS. Bila server DNS tidak menjawab, alat tetap memakai alamat yang dimilikinya.
- Bila pertanyaannya sendiri tidak dijawab, alat memakai cara pustaka, yang memberi satu alamat.

**Pemeriksaan sertifikat tetap sama persis.** Yang berganti hanya alamat IP sambungannya. Nama server tetap dikirim ke server (SNI) dan dicocokkan dengan sertifikatnya, dan sertifikatnya tetap harus berujung di salah satu sertifikat akar. Alat memanggil fungsi pustaka yang sama seperti sebelumnya; sebuah tes memastikan tidak ada yang menghapus namanya tanpa sengaja.

| Keadaan dalam simulasi 24 jam                             | Kiriman per hari, satu alamat → semua alamat | Waktu terlama tanpa bacaan |
| --------------------------------------------------------- | -------------------------------------------: | -------------------------: |
| Satu dari dua alamat diam selama 94 menit                 |                                    673 → 720 |           96,7 → 2,7 menit |
| Satu dari dua alamat tidak bisa dijangkau selama 94 menit |                                    673 → 720 |           96,7 → 2,7 menit |
| Alamat pertama diam sejak alat menyala                    |                                      0 → 720 | sepanjang hari → 2,0 menit |
| Kedua alamat diam selama 94 menit                         |                                    673 → 673 |          96,7 → 96,7 menit |
| Hanya ada satu alamat, diam selama 94 menit               |                                    673 → 673 |          96,7 → 96,7 menit |

Tangki yang stabil mengirim tanda hidup tiap 2 menit, jadi 2 menit tanpa bacaan itu normal.

Pesan serial yang berkaitan:

| Pesan                                                             | Artinya                                                                            |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `Operasi jaringan selesai dalam ... ms`                           | Lama satu percobaan kirim atau satu pertanyaan ukuran rekaman TLS                  |
| `Jabat tangan TLS: ... ms`                                        | Lama jabat tangan TLS                                                              |
| `Alamat server: ..., ... (dipakai)`                               | Semua alamat server; yang sedang dipakai diberi tanda                              |
| `Alamat server ini gagal berturut-turut ...`                      | Alamat itu gagal dua kali berturut-turut; percobaan berikutnya memakai alamat lain |
| `DNS tidak menjawab: alamat server yang tersimpan tetap dipakai.` | Server DNS tidak menjawab; alat melanjutkan dengan alamat yang dimilikinya         |
| `Kirim ditunda: menunggu giliran percobaan ulang (...)`           | Server baru saja gagal; dicoba lagi setelah sejumlah pengukuran                    |
| `Kirim ditunda: pengukuran ini terlambat ...`                     | Operasi sebelumnya lama; jaringan dipakai lagi di pengukuran berikutnya            |
| `Kirim dilewati: WiFi belum tersambung ...`                       | Wi-Fi putus; sambung ulang berjalan sendiri                                        |
| `WiFi belum tersambung. Mulai sambung ulang tanpa menunggu.`      | Alat memulai sambung ulang (paling sering tiap 30 detik)                           |
| `Bacaan dikirim pada pengukuran berikutnya.`                      | Siklus ini dipakai untuk tanya ukuran rekaman TLS                                  |
| `Pengukuran terlambat ... ms dari jadwal ...`                     | Pengukuran mulai lebih dari 1 detik setelah jadwalnya                              |

## Kenapa belum ada antrean kiriman

Ide awalnya: bacaan BOOT, CHANGE, atau FAST yang gagal terkirim disimpan di LittleFS, lalu
dikirim belakangan saat server hidup lagi. Sebelum membangunnya, perilaku server diperiksa
dengan tes otomatis terhadap MySQL lokal
(`src/features/monitoring/tests/integration/ingest-late-reading.integration.test.ts`, tanpa
mengubah kode server). Hasilnya per 20 Desember 2026:

| Syarat agar kiriman susulan aman                           | Hasil                                                                                              |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Waktu ukur dari alat (`ts`) disimpan                       | Ya, bila selisihnya dengan waktu server di bawah 24 jam                                            |
| Bacaan lama tidak menimpa snapshot terbaru yang lebih baru | **Tidak.** Snapshot terbaru ikut kiriman yang paling akhir **diterima**, walau bacaannya lebih tua |
| Ringkasan 5 menit tetap benar                              | **Tidak.** Bacaan lama masuk kotak 5 menit **waktu terima** dan dirata-rata dengan bacaan sekarang |
| Pembatas jumlah permintaan tidak menolak rentetan kecil    | Ya, 10 kiriman beruntun diterima (batas 120 per menit per alat dan alamat)                         |

Jadi bila alat mengirim bacaan susulan, dashboard bisa menampilkan isi tangki yang sudah lama
sebagai isi sekarang, dan grafik riwayat ikut salah. Karena itu antrean **tidak** dibangun.
Yang tetap ada: kiriman BOOT atau CHANGE yang tertunda disimpan di RAM dan dikirim dengan angka
**terbaru**, bukan angka lama. Bacaan di antara itu tidak dikirim ulang, dan semuanya hilang bila
listrik padam sebelum terkirim.

Antrean baru masuk akal setelah kontrak perangkat v2 ada ([ADR 0006](decisions/0006-kontrak-perangkat-berversi.md)), misalnya: ringkasan 5 menit memakai
waktu ukur bila waktunya dari alat, snapshot terbaru dibandingkan dengan waktu ukur, kiriman
susulan diberi tanda, dan umur susulan dibatasi di bawah 24 jam.
