<!--
Write everything twice: the complete text in English, and then the same content in Indonesian.
If you are not part of the team, one of the two languages is enough.
Text between these arrows is a hint. It stays invisible after you open the pull request.

Tulis semuanya dua kali: isi lengkap dalam bahasa Inggris, lalu isi yang sama dalam bahasa Indonesia.
Bagi yang bukan anggota tim, satu dari kedua bahasa itu sudah cukup.
Teks di antara tanda panah ini adalah petunjuk. Teksnya tidak terlihat setelah pull request dibuka.
-->

## English

### Summary (Ringkasan)

<!-- What changes, and what should be better afterwards? Use words that people who do not program understand. -->

### Reason (Alasan)

<!-- Which problem or need is behind the change? Name the issue or the decision record (ADR), if there is one. -->

### Scope (Ruang lingkup)

#### Changed (Diubah)

- <!-- The main changes. -->

#### Left unchanged on purpose (Sengaja tidak diubah)

- <!-- The limits that you did not touch on purpose. -->

### Proof that the behavior is the same (Bukti paritas perilaku)

<!--
For a cleanup of the code (refactor), a newer version of a library, or a change of the structure: show that the
application still behaves the same. For example: tests that pass, a comparison of API answers before and after,
screenshots of the affected pages at a width of 1440, 820, and 390 px. Name every difference that is intended.
Write "Not relevant" when only documentation changes.
-->

### How it was checked (Cara verifikasi)

<!-- The commands and the manual checks that you did, with their results. -->

```text
pnpm check
```

### Effect (Dampak)

- Device contract (`/api/ingest`, firmware packages): none / explain
- Database and migrations: none / explain
- Security and privacy: none / explain
- Production (users, field devices, deployment): none / explain

## Bahasa Indonesia

### Ringkasan

<!-- Apa yang berubah, dan apa yang seharusnya lebih baik sesudahnya? Pakai kata yang dipahami orang non-programmer. -->

### Alasan

<!-- Masalah atau kebutuhan apa yang menjadi dasar perubahan ini? Sebutkan issue atau catatan keputusan (ADR) bila ada. -->

### Ruang lingkup

#### Diubah

- <!-- Perubahan utama. -->

#### Sengaja tidak diubah

- <!-- Batas yang sengaja tidak disentuh. -->

### Bukti paritas perilaku

<!--
Untuk perapian kode (refactor), pembaruan versi pustaka, atau perubahan struktur: tunjukkan bahwa perilaku aplikasi
tetap sama. Contohnya: tes yang lulus, perbandingan respons API sebelum dan sesudah, screenshot halaman yang
tersentuh pada lebar 1440, 820, dan 390 px. Sebutkan setiap perbedaan yang memang disengaja.
Tulis "Tidak relevan" bila yang berubah hanya dokumentasi.
-->

### Cara verifikasi

<!-- Perintah dan pemeriksaan manual yang sudah dijalankan beserta hasilnya. -->

```text
pnpm check
```

### Dampak

- Kontrak perangkat (`/api/ingest`, paket firmware): tidak ada / jelaskan
- Database dan migrasi: tidak ada / jelaskan
- Keamanan dan privasi: tidak ada / jelaskan
- Produksi (pengguna, perangkat lapangan, deployment): tidak ada / jelaskan

## Checklist (Daftar periksa)

- [ ] The change has one main purpose. (Perubahan hanya mempunyai satu tujuan utama.)
- [ ] I have read the whole diff. (Saya sudah membaca seluruh diff.)
- [ ] `pnpm check` passes. (`pnpm check` lulus.)
- [ ] The behavior does not change, except for what is described above. (Tidak ada perubahan perilaku selain yang disebut di atas.)
- [ ] Device contract v1 is unchanged, or the change is explained and approved. (Kontrak perangkat v1 tidak berubah, atau perubahannya dijelaskan dan disetujui.)
- [ ] The documentation and the changelog (`CHANGELOG.md` and `docs/id/CHANGELOG.md`) are updated in both languages where needed. (Dokumentasi dan changelog (`CHANGELOG.md` dan `docs/id/CHANGELOG.md`) diperbarui dalam kedua bahasa bila perlu.)
- [ ] There are no secrets, no personal data, no operational data of a site, and no local notes. (Tidak ada rahasia, data pribadi, data operasional lokasi, atau catatan lokal.)
