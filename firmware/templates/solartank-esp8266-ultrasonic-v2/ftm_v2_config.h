#pragma once

/*
  Pengaturan bawaan firmware v2 — semuanya di satu tempat.

  Setiap nilai di bawah boleh ditimpa sebelum kompilasi (misalnya dengan
  #define di device_config.h). Interval ukur, interval tanda hidup, dan ambang
  perubahan juga bisa diubah lewat kabel serial lalu disimpan dengan SAVE
  (lihat docs/firmware-v2.md). Nilai di sini hanya dipakai bila belum ada
  pengaturan tersimpan.
*/

// Seberapa sering tangki diukur. 20 detik sama dengan v1, jadi perubahan
// tetap cepat terlihat walau kiriman ke server jauh lebih jarang.
#ifndef SOLARTANK_SAMPLE_INTERVAL_MS
  #define SOLARTANK_SAMPLE_INTERVAL_MS 20000UL
#endif

// Kiriman "masih hidup" bila tidak ada kiriman lain selama ini. 2 menit
// membuat setiap kotak ringkasan 5 menit di server tetap terisi minimal dua
// bacaan. Nilai expected_report_interval_sec di payload ikut nilai ini.
#ifndef SOLARTANK_HEARTBEAT_INTERVAL_MS
  #define SOLARTANK_HEARTBEAT_INTERVAL_MS 120000UL
#endif

// Setelah perubahan terkonfirmasi, setiap pengukuran dikirim selama waktu ini
// supaya pengisian atau pengurasan tampil sebagai kurva yang halus.
#ifndef SOLARTANK_FAST_MODE_DURATION_MS
  #define SOLARTANK_FAST_MODE_DURATION_MS 300000UL
#endif

// Berapa pengukuran valid berturut-turut (searah) yang harus melewati ambang
// sebelum dianggap perubahan sungguhan. 3 x 20 detik = 40 detik setelah
// perubahan pertama terlihat.
#ifndef SOLARTANK_CHANGE_CONFIRM_COUNT
  #define SOLARTANK_CHANGE_CONFIRM_COUNT 3
#endif

// Ambang perubahan bawaan = nilai terbesar dari dua angka berikut:
// - persentase kapasitas tangki (3%), dan
// - volume setara tinggi cairan 1,5 cm untuk bentuk tangki itu.
// Riak bacaan sensor sekitar 1 cm dan pengaruh suhu bisa sampai sekitar 1,5 cm,
// jadi perubahan yang lebih kecil dari itu tidak layak dikirim.
#ifndef SOLARTANK_CHANGE_PERCENT_OF_CAPACITY
  #define SOLARTANK_CHANGE_PERCENT_OF_CAPACITY 3.0f
#endif
// Disimpan dalam persepuluhan persen (settings_store.h): 0,1 sampai 100 %.
static_assert(SOLARTANK_CHANGE_PERCENT_OF_CAPACITY >= 0.1f && SOLARTANK_CHANGE_PERCENT_OF_CAPACITY <= 100.0f,
              "SOLARTANK_CHANGE_PERCENT_OF_CAPACITY harus 0,1 sampai 100.");

#ifndef SOLARTANK_CHANGE_MIN_HEIGHT_CM
  #define SOLARTANK_CHANGE_MIN_HEIGHT_CM 1.5f
#endif

// Isi angka liter di sini untuk memaksa ambang tertentu. 0 = hitung otomatis
// dari dua aturan di atas.
#ifndef SOLARTANK_CHANGE_THRESHOLD_LITER
  #define SOLARTANK_CHANGE_THRESHOLD_LITER 0.0f
#endif

// Satu pengukuran memakai beberapa pantulan sensor. Pengukuran hanya dianggap
// valid bila cukup banyak pantulan yang valid; nilainya diambil dari median
// (nilai tengah) pantulan yang valid.
#ifndef SOLARTANK_ECHO_SAMPLES
  #define SOLARTANK_ECHO_SAMPLES 5
#endif

#ifndef SOLARTANK_ECHO_MIN_VALID
  #define SOLARTANK_ECHO_MIN_VALID 3
#endif

/* ---------------- Jaringan (lihat network_schedule.h) ---------------- */

// Batas waktu mencari alamat IP server (DNS) sebelum setiap koneksi.
#ifndef SOLARTANK_DNS_TIMEOUT_MS
  #define SOLARTANK_DNS_TIMEOUT_MS 2000UL
#endif

// Batas waktu setiap langkah HTTP/TLS: sambung, jabat tangan TLS, kirim,
// tunggu jawaban, baca jawaban. v1 memakai 15 detik. Dengan 5 detik, satu
// percobaan paling lama 2 + 5 x 5 = 27 detik walau server menahan setiap
// langkah, dan server yang berhenti menjawab menahan alat sekitar 5 detik saja.
// Jabat tangan TLS dengan pemeriksaan sertifikat harus selesai dalam batas ini:
// ukur lamanya di uji meja sebelum mengubah nilai ini.
#ifndef SOLARTANK_HTTP_STEP_TIMEOUT_MS
  #define SOLARTANK_HTTP_STEP_TIMEOUT_MS 5000UL
#endif

// Selama Wi-Fi putus, alat memulai sambung ulang paling sering setiap selang
// ini, tanpa menunggu hasilnya. Pengukuran tetap berjalan.
#ifndef SOLARTANK_WIFI_RETRY_INTERVAL_MS
  #define SOLARTANK_WIFI_RETRY_INTERVAL_MS 30000UL
#endif

static_assert(SOLARTANK_DNS_TIMEOUT_MS >= 500 && SOLARTANK_DNS_TIMEOUT_MS <= 10000,
              "SOLARTANK_DNS_TIMEOUT_MS harus 500 sampai 10000.");
// Pustaka HTTP menyimpan batas waktu sebagai uint16_t (paling besar 65535 ms).
static_assert(SOLARTANK_HTTP_STEP_TIMEOUT_MS >= 1000 && SOLARTANK_HTTP_STEP_TIMEOUT_MS <= 15000,
              "SOLARTANK_HTTP_STEP_TIMEOUT_MS harus 1000 sampai 15000.");
static_assert(SOLARTANK_WIFI_RETRY_INTERVAL_MS >= 5000,
              "SOLARTANK_WIFI_RETRY_INTERVAL_MS minimal 5000.");

/* ---------------- Keamanan koneksi (lihat security_policy.h) ---------------- */

// SAKLAR LAB. 0 (bawaan) = sertifikat server selalu diperiksa. 1 = koneksi
// https:// TIDAK memeriksa sertifikat, hanya untuk uji di lab dengan server
// buatan sendiri. Jangan pernah dipakai untuk alat lapangan.
// `pnpm firmware:compile` menolak konfigurasi yang menyalakan saklar ini
// kecuali diminta dengan sengaja (--izinkan-tls-lab).
#ifndef SOLARTANK_TLS_INSECURE_LAB
  #define SOLARTANK_TLS_INSECURE_LAB 0
#endif

#if SOLARTANK_TLS_INSECURE_LAB
  #warning "SOLARTANK_TLS_INSECURE_LAB aktif: sertifikat server TIDAK diperiksa. Hanya untuk uji lab."
#endif

// Jam alat dianggap benar bila sudah lewat tanggal ini (1 Desember 2026,
// 00:00 UTC, dalam detik sejak 1970). Sebelum NTP menyetel jam, nilainya
// mendekati 0, jadi sertifikat belum bisa diperiksa dan kiriman ditahan.
#ifndef SOLARTANK_CLOCK_MIN_EPOCH
  #define SOLARTANK_CLOCK_MIN_EPOCH 1796083200UL
#endif

// Buffer terima TLS untuk server yang tidak mendukung rekaman kecil (MFLN),
// misalnya server di belakang tunnel HTTPS. Rekaman terbesar yang pernah
// terukur dari server seperti itu 4.740 B. Dengan 6 KB, pembaruan program
// lewat internet masih muat di memori alat; dengan 16 KB tidak. Bila server
// ternyata mengirim rekaman yang lebih besar, alat naik sendiri ke 16 KB
// (TlsRecordState di security_policy.h) dan menuliskannya di Serial.
#ifndef SOLARTANK_TLS_FULL_RECEIVE_BUFFER
  #define SOLARTANK_TLS_FULL_RECEIVE_BUFFER 6144
#endif

// Cadangan memori yang harus tetap tersisa di luar kebutuhan TLS itu sendiri
// (pesan HTTP, buffer jaringan, halaman lokal) sebelum koneksi dimulai.
#ifndef SOLARTANK_TLS_HEAP_RESERVE_BYTES
  #define SOLARTANK_TLS_HEAP_RESERVE_BYTES 4096UL
#endif

static_assert(SOLARTANK_TLS_INSECURE_LAB == 0 || SOLARTANK_TLS_INSECURE_LAB == 1,
              "SOLARTANK_TLS_INSECURE_LAB harus 0 atau 1.");
static_assert(SOLARTANK_TLS_FULL_RECEIVE_BUFFER >= 512 && SOLARTANK_TLS_FULL_RECEIVE_BUFFER <= 16384,
              "SOLARTANK_TLS_FULL_RECEIVE_BUFFER harus 512 sampai 16384.");

static_assert(SOLARTANK_ECHO_SAMPLES >= 3 && SOLARTANK_ECHO_SAMPLES <= 9,
              "SOLARTANK_ECHO_SAMPLES harus 3 sampai 9.");
static_assert(SOLARTANK_ECHO_MIN_VALID >= 1 &&
                SOLARTANK_ECHO_MIN_VALID <= SOLARTANK_ECHO_SAMPLES,
              "SOLARTANK_ECHO_MIN_VALID harus 1 sampai SOLARTANK_ECHO_SAMPLES.");
static_assert(SOLARTANK_CHANGE_CONFIRM_COUNT >= 1,
              "SOLARTANK_CHANGE_CONFIRM_COUNT minimal 1.");
static_assert(SOLARTANK_HEARTBEAT_INTERVAL_MS >= 2 * SOLARTANK_SAMPLE_INTERVAL_MS,
              "Interval tanda hidup minimal 2 x interval ukur (supaya check-in pemeliharaan selalu dapat giliran).");
