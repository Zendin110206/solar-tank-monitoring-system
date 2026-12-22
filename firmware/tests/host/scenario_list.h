#pragma once

// Daftar keadaan buatan untuk scenario_simulator.cpp. (a)-(h) sama dengan
// sebelumnya; (i)-(n) menguji jaringan yang bermasalah; (o)-(p) menguji
// pembaruan program lewat internet (FW-REMOTE); (q)-(u) menguji server yang
// punya beberapa alamat IP (server_addresses.h); (v) memakai lama jawaban yang
// pernah diukur.

#include <cstdint>
#include <functional>
#include <vector>

#include "simulator_model.h"

namespace sim {

using TimeFlag = std::function<bool(uint32_t)>;

struct Scenario {
  const char *code;
  const char *name;
  std::function<float(uint32_t)> trueLiter;         // isi tangki sebenarnya pada waktu t
  float echoDropRate = 0.0f;                        // peluang satu pantulan hilang
  TimeFlag sensorBlind;                             // semua pantulan gagal
  std::function<ServerCondition(uint32_t)> server;  // kosong = server selalu normal
  uint8_t addressCount = 1;                         // alamat IP di jawaban DNS
  // Keadaan server per alamat (0 = alamat pertama di jawaban DNS); mengalahkan server.
  std::function<ServerCondition(uint8_t, uint32_t)> addressServer;
  std::vector<uint32_t> rebootsAtMs;
  TimeFlag clockNotSet;      // jam belum disetel NTP: kiriman https ditahan
  TimeFlag accessPointDown;  // titik akses Wi-Fi mati
  bool expectChange = false;    // kejadian cepat: harus ada CHANGE dan FAST
  bool networkTrouble = false;  // jeda CHANGE boleh lebih dari 60 s karena jaringan
  uint32_t updateOfferAtMs = 0;   // server menawarkan pembaruan mulai saat ini (0 = tidak)
  uint32_t updateBytes = 0;       // ukuran program pembaruan bertanda tangan
};

struct NamedTank {
  const char *name;
  ftm::TankGeometry tank;
};

inline uint32_t hours(float h) { return static_cast<uint32_t>(h * 3600000.0f); }

const uint32_t MINUTE_MS = 60000UL;

inline bool within(uint32_t t, uint32_t startMs, uint32_t durationMs) {
  return t >= startMs && t - startMs < durationMs;
}

// Isi ulang +30% kapasitas dalam 5 menit mulai startMs.
inline std::function<float(uint32_t)> refillAt(uint32_t startMs, float base, float cap) {
  return [=](uint32_t t) {
    const uint32_t start = startMs, end = start + 5UL * MINUTE_MS;
    if (t < start) return base;
    if (t >= end) return base + 0.30f * cap;
    return base + 0.30f * cap * float(t - start) / float(end - start);
  };
}

inline std::function<ServerCondition(uint32_t)> serverDuring(uint32_t startMs, uint32_t durationMs,
                                                             ServerState state, uint32_t delayMs = 0) {
  return [=](uint32_t t) {
    return within(t, startMs, durationMs) ? ServerCondition{state, delayMs}
                                              : ServerCondition{SERVER_UP, 0};
  };
}

// Lama jawaban dua alamat server lewat tunnel HTTPS, diukur dari komputer tiap
// menit pada 22 Desember 2026 (sambung, jabat tangan, dan jawaban dijumlah, jadi
// lebih lama daripada langkah menunggu jawaban saja). Dua puluh nilai dari yang
// tercepat sampai yang terlama; yang gagal tidak ikut.
const uint32_t MEASURED_ANSWER_MS[2][20] = {
  {780, 900, 970, 1100, 1170, 1250, 1290, 1390, 1470, 1620, 1780, 1960, 2100, 2330, 2540, 3030, 3500, 5120, 7220, 18480},
  {670, 710, 730, 750, 770, 790, 820, 840, 860, 890, 910, 950, 980, 1020, 1070, 1130, 1200, 1280, 1420, 7690},
};

// Nilai acak tetap: selalu sama untuk siklus ukur yang sama.
inline uint32_t measuredAnswerMs(uint8_t address, uint32_t t) {
  const uint32_t mixed = (t / 20000UL + 1UL) * 2654435761UL;
  return MEASURED_ANSWER_MS[address % 2][(mixed >> 16) % 20];
}

inline std::vector<Scenario> buildScenarios(const ftm::TankGeometry &tank) {
  const float cap = tank.capacityLiter;
  const float base = cap * 0.60f;
  std::vector<Scenario> list;
  list.reserve(24);  // referensi hasil add() dipakai sebelum add() berikutnya
  auto add = [&](const char *code, const char *name, std::function<float(uint32_t)> liter) -> Scenario & {
    Scenario scenario;
    scenario.code = code;
    scenario.name = name;
    scenario.trueLiter = liter;
    list.push_back(scenario);
    return list.back();
  };

  add("a", "stabil, riak +-1 cm", [=](uint32_t) { return base; });
  add("b", "isi ulang +30% dalam 5 menit", refillAt(hours(10.0f), base, cap)).expectChange = true;

  // Genset 4 jam dengan konsumsi 3% kapasitas per jam (1200 L -> 36 L/jam).
  add("c", "genset jalan 4 jam, turun pelan", [=](uint32_t t) {
    const uint32_t start = hours(13.0f), end = hours(17.0f);
    const float perMs = 0.03f * cap / 3600000.0f;
    if (t < start) return base;
    if (t >= end) return base - perMs * float(end - start);
    return base - perMs * float(t - start);
  });

  add("d", "turun mendadak -20% dalam 1 menit", [=](uint32_t t) {
    const uint32_t start = hours(2.5f), end = start + 60000UL;
    if (t < start) return base;
    if (t >= end) return base - 0.20f * cap;
    return base - 0.20f * cap * float(t - start) / float(end - start);
  }).expectChange = true;

  // 30% pantulan hilang acak, tiga kali sensor buta 10 menit, dan isi ulang
  // yang terjadi saat sensor sedang buta.
  Scenario &e = add("e", "pantulan hilang 30% + sensor buta 3x10 menit", [=](uint32_t t) {
    return t < hours(6.05f) ? base : base + 0.25f * cap;
  });
  e.echoDropRate = 0.30f;
  e.sensorBlind = [](uint32_t t) {
    return within(t, hours(1.0f), 10 * MINUTE_MS) || within(t, hours(6.0f), 10 * MINUTE_MS) ||
           within(t, hours(20.0f), 10 * MINUTE_MS);
  };

  Scenario &f = add("f", "restart di tengah (2x), saat stabil dan saat turun", [=](uint32_t t) {
    const uint32_t start = hours(14.0f), end = hours(15.0f);
    if (t < start) return base;
    if (t >= end) return base - 0.10f * cap;
    return base - 0.10f * cap * float(t - start) / float(end - start);
  });
  f.rebootsAtMs = {hours(12.0f), hours(14.5f)};

  Scenario &g = add("g", "server mati 10 menit saat isi ulang", refillAt(hours(9.0f), base, cap));
  g.server = serverDuring(hours(9.0f), 10 * MINUTE_MS, SERVER_UNREACHABLE);
  g.expectChange = g.networkTrouble = true;

  // Jam belum disetel 10 menit setelah nyala, isi ulang di menit ke-4: kiriman
  // https ditahan; begitu jam benar, BOOT terkirim dengan isi tangki terbaru.
  Scenario &h = add("h", "jam belum disetel 10 menit setelah nyala, isi ulang di menit ke-4",
                    refillAt(4 * MINUTE_MS, base, cap));
  h.clockNotSet = [](uint32_t t) { return t < 10 * MINUTE_MS; };
  h.networkTrouble = true;

  Scenario &i = add("i", "server mati 1 jam (tidak menjawab), isi ulang di tengahnya",
                    refillAt(hours(8.0f) + 20 * MINUTE_MS, base, cap));
  i.server = serverDuring(hours(8.0f), hours(1.0f), SERVER_UNREACHABLE);
  i.expectChange = i.networkTrouble = true;

  Scenario &j = add("j", "server macet 1 jam (menerima sambungan lalu diam), isi ulang di tengahnya",
                    refillAt(hours(14.0f) + 20 * MINUTE_MS, base, cap));
  j.server = serverDuring(hours(14.0f), hours(1.0f), SERVER_HUNG);
  j.expectChange = j.networkTrouble = true;

  Scenario &k = add("k", "server lambat 2 jam (jawab 3 s, di bawah batas), isi ulang", refillAt(hours(10.5f), base, cap));
  k.server = serverDuring(hours(10.0f), hours(2.0f), SERVER_SLOW, 3000);
  k.expectChange = true;

  Scenario &l = add("l", "server lambat 1 jam (jawab 8 s, lewat batas), isi ulang", refillAt(hours(16.0f) + 20 * MINUTE_MS, base, cap));
  l.server = serverDuring(hours(16.0f), hours(1.0f), SERVER_SLOW, 8000);
  l.expectChange = l.networkTrouble = true;

  Scenario &m = add("m", "server menahan setiap langkah sampai batas 1 jam, isi ulang", refillAt(hours(18.0f) + 20 * MINUTE_MS, base, cap));
  m.server = serverDuring(hours(18.0f), hours(1.0f), SERVER_STALLING);
  m.expectChange = m.networkTrouble = true;

  // Titik akses mati 60 s di setiap 3 menit selama 4 jam (Wi-Fi putus-sambung).
  Scenario &n = add("n", "Wi-Fi putus-sambung 4 jam (mati 1 menit tiap 3 menit), isi ulang", refillAt(hours(5.0f), base, cap));
  n.accessPointDown = [](uint32_t t) { return within(t, hours(4.0f), hours(4.0f)) && (t % 180000UL) >= 120000UL; };
  n.expectChange = n.networkTrouble = true;

  // Pembaruan program 529 KB (ukuran program v2 dengan kunci publik, bertanda tangan) ditawarkan
  // di jam ke-2; tangki diisi ulang saat unduhan berjalan.
  Scenario &o = add("o", "pembaruan program 529 KB, isi ulang saat mengunduh", refillAt(hours(2.0f) + 5 * MINUTE_MS, base, cap));
  o.updateOfferAtMs = hours(2.0f);
  o.updateBytes = 529156;
  o.expectChange = true;

  // Server mati 10 menit di tengah unduhan: selama server mati alat tidak
  // meminta potongan (syaratnya sama dengan kiriman bacaan), lalu melanjutkan
  // dari potongan terakhir setelah server kembali. Batal aman setelah 5
  // potongan gagal berturut-turut diuji di remote_maintenance_tests.h.
  Scenario &q = add("p", "pembaruan program, server mati 10 menit di tengah unduhan", [=](uint32_t) { return base; });
  q.updateOfferAtMs = hours(2.0f);
  q.updateBytes = 529156;
  q.server = serverDuring(hours(2.0f) + 6 * MINUTE_MS, 10 * MINUTE_MS, SERVER_UNREACHABLE);
  q.networkTrouble = true;

  // Kejadian nyata 22 Desember 2026: satu dari dua alamat menerima sambungan
  // lalu diam selama 94 menit, alamat lainnya selalu lancar.
  const uint32_t outageStart = hours(6.0f), outage = 94 * MINUTE_MS;
  auto twoAddresses = [&](const char *code, const char *name, ServerState state, bool both) {
    Scenario &s = add(code, name, [=](uint32_t) { return base; });
    s.addressCount = 2;
    s.networkTrouble = true;
    s.addressServer = [=](uint8_t address, uint32_t t) {
      const bool bad = within(t, outageStart, outage) && (both || address == 0);
      return ServerCondition{bad ? state : SERVER_UP, 0};
    };
  };
  twoAddresses("q", "satu dari dua alamat macet 94 menit (menerima sambungan lalu diam)", SERVER_HUNG, false);
  twoAddresses("r", "satu dari dua alamat tidak bisa disambung 94 menit", SERVER_UNREACHABLE, false);
  twoAddresses("s", "kedua alamat macet 94 menit", SERVER_HUNG, true);

  Scenario &single = add("t", "hanya ada satu alamat, macet 94 menit", [=](uint32_t) { return base; });
  single.server = serverDuring(outageStart, outage, SERVER_HUNG);
  single.networkTrouble = true;

  Scenario &first = add("u", "alamat pertama sudah macet sejak alat menyala", [=](uint32_t) { return base; });
  first.addressCount = 2;
  first.networkTrouble = true;
  first.addressServer = [](uint8_t address, uint32_t) {
    return ServerCondition{address == 0 ? SERVER_HUNG : SERVER_UP, 0};
  };

  // Batas langkah menunggu jawaban: dengan jawaban selambat yang pernah diukur,
  // sebagian kiriman gagal, tetapi alat tidak boleh lama diam.
  Scenario &slow = add("v", "jawaban selambat hasil ukur 22 Desember, sepanjang hari", [=](uint32_t) { return base; });
  slow.addressCount = 2;
  slow.networkTrouble = true;
  slow.addressServer = [](uint8_t address, uint32_t t) {
    return ServerCondition{SERVER_SLOW, measuredAnswerMs(address, t)};
  };
  return list;
}

}  // namespace sim
