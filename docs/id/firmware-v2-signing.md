# Firmware v2: program bertanda tangan dan kuncinya

[English](../firmware-v2-signing.md) | **Bahasa Indonesia**

> **Dicocokkan dengan kode di branch `dev` (versi program 2.2.0) pada 22 Desember 2026.** [Firmware v2](firmware-v2.md) adalah halaman utamanya. Pembaruan lewat **internet** dijelaskan di [pemeliharaan jarak jauh](firmware-v2-maintenance.md).

Tanda tangan membuktikan bahwa sebuah program berasal dari pemegang kunci FTM dan tidak diubah di jalan. Alat memeriksanya sebelum memasang program baru, baik yang datang lewat internet maupun lewat Wi-Fi lokasi. Halaman ini menjelaskan pembaruan lewat Wi-Fi lokasi, cara menandatangani program, dan cara menyimpan kuncinya.

## Pembaruan lewat Wi-Fi lokasi (OTA)

OTA (_over the air_) artinya program baru dikirim ke alat lewat Wi-Fi lokasi, tanpa kabel USB.
Di v1 OTA hanya dijaga sandi: siapa pun yang tahu atau berhasil menebak sandinya bisa memasang program apa saja. Di v2 OTA dijaga dua hal sekaligus:

1. **Sandi OTA** (`SOLARTANK_OTA_PASSWORD`, minimal 8 karakter, wajib saat kompilasi).
2. **Tanda tangan.** Alat hanya mau memasang program yang ditandatangani kunci privat
   (`private.key`) pasangan kunci publik (`public.key`) yang tertanam saat kompilasi. Program
   tanpa tanda tangan, yang diubah sedikit saja, atau yang ditandatangani kunci lain ditolak,
   dan program lama tetap berjalan.

| Saat kompilasi                    | Akibat                                                                                                                                              |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `public.key` ada di folder sketsa | OTA aktif, hanya menerima program bertanda tangan dengan sandi. Serial: `OTA lewat jaringan: aktif, hanya program bertanda tangan dan dengan sandi` |
| Tidak ada `public.key`            | OTA **mati**; pembaruan hanya lewat kabel USB. Serial: `OTA lewat jaringan: MATI (dikompilasi tanpa public.key) ...`                                |

Paket dari dashboard mematikan OTA lewat Wi-Fi lokasi (`SOLARTANK_LOCAL_OTA_ENABLED 0`), juga bila `public.key` ada di dalamnya. Tidak ada mode OTA dengan sandi saja. Pembaruan lewat kabel USB tidak memeriksa tanda tangan:
siapa pun yang memegang alat secara fisik memang bisa memasang program apa pun.

Cara kerjanya memakai fitur bawaan core ESP8266. Saat kompilasi, core membaca `public.key` di
folder sketsa dan menanamkannya ke program. Sebelum program baru dipasang, pustaka pembaruan
(Updater) memeriksa tanda tangannya. Sketsa juga memasang pemeriksa itu sendiri, supaya tetap
aktif bila alat kompilasi memakai core hasil kompilasi lama yang dibuat tanpa kunci.

Pesan serial saat pembaruan: `OTA: menerima program baru ...`, lalu
`OTA: tanda tangan cocok, program baru dipasang` atau `OTA gagal: program DITOLAK: tidak
ditandatangani kunci pasangan public.key alat, program lama tetap dipakai`. Sandi yang salah
memberi `OTA gagal: sandi OTA salah`.

## Membuat kunci dan menandatangani program

`scripts/firmware-sign.mjs` hanya memakai Node.js (tanpa pustaka tambahan). Perintahnya tiga: `buat-kunci` membuat kuncinya, `tandatangani` menandatangani, dan `periksa` memeriksa:

```powershell
node scripts/firmware-sign.mjs buat-kunci <folder-aman>
node scripts/firmware-sign.mjs tandatangani --kunci-privat <folder-aman>\private.key solar_tank_firmware.ino.bin
node scripts/firmware-sign.mjs periksa --kunci-publik <folder-aman>\public.key solar_tank_firmware.ino.bin.signed
```

1. Pemegang kunci membuat pasangan kunci sekali (RSA 2048 bit). Skrip menolak folder di dalam
   repositori dan tidak menimpa kunci yang sudah ada.
2. `public.key` disalin ke folder sketsa sebelum kompilasi, baik untuk pemasangan pertama lewat
   USB maupun untuk program OTA berikutnya. `private.key` **tidak pernah** masuk folder sketsa.
3. Program hasil kompilasi (`solar_tank_firmware.ino.bin` di folder build) ditandatangani pemegang
   kunci menjadi `solar_tank_firmware.ino.bin.signed`, lalu diperiksa dengan perintah `periksa`
   (aturannya sama dengan alat).
4. Berkas `.signed` dikirim dengan `espota.py` bawaan core ESP8266:
   `python espota.py -i <IP alat> -p 8266 --auth=<sandi OTA> -f solar_tank_firmware.ino.bin.signed`.
   Tombol upload lewat port jaringan di Arduino IDE mengirim `.bin` yang **belum** bertanda
   tangan, jadi ditolak alat. Itu perilaku yang benar.

Format tanda tangannya sama persis dengan alat bawaan core (`tools/signing.py`, yang memakai
`openssl dgst -sha256 -sign`), jadi program yang ditandatangani dengan cara itu juga diterima.

## Pemegang kunci

- Satu pasangan kunci untuk semua alat FTM. Kunci privat dipegang **satu penanggung jawab rilis
  firmware**, disimpan **offline** (misalnya di flashdisk terenkripsi), dengan satu salinan
  cadangan di tempat aman terpisah.
- Kunci privat tidak pernah disimpan di repositori, dikirim lewat chat atau email, disimpan di
  layanan awan, atau ditinggal di laptop teknisi. Teknisi hanya menerima `public.key` dan program
  yang sudah bertanda tangan. `.gitignore` repositori juga mengabaikan `*.key` sebagai pengaman
  tambahan.
- **Kunci privat hilang:** alat tidak bisa diperbarui lewat OTA lagi, tetapi tetap berjalan
  seperti biasa. Pembaruan dilakukan lewat kabel USB di setiap alat, dengan program yang memakai
  `public.key` baru.
- **Kunci privat bocor:** orang lain bisa membuat program yang diterima alat, tetapi tetap butuh sandi OTA dan akses ke Wi-Fi lokasi, atau akun admin FTM untuk pembaruan lewat internet. Segera buat pasangan kunci baru, ganti sandi OTA, dan
  pasang program dengan `public.key` baru di setiap alat.
- **Ganti kunci terencana:** kirim program yang ditandatangani kunci lama tetapi berisi `public.key` baru. Setelah itu alat hanya menerima kunci baru.
- Repositori sengaja **tidak** berisi kunci apa pun, termasuk kunci publik contoh. Kunci publik
  contoh di templat akan ikut tertanam di setiap program yang dikompilasi dari templat, dan siapa
  pun yang punya pasangannya bisa memperbarui alat itu. Pembuktian di komputer memakai pasangan
  kunci sekali pakai yang dibuat saat itu juga dan langsung dibuang.
