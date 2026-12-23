const ANSWER_TIMEOUT_MS = 10_000;

// Ditanyakan sebelum halaman disegarkan. Bila server atau databasenya sedang tidak
// menjawab, halaman tetap menampilkan angka terakhir, bukan berubah menjadi
// halaman galat. Sesi yang habis (401) tetap dianggap jawaban: penyegarannya yang
// membawa orang ke halaman masuk.
export async function isBackendAnswering(): Promise<boolean> {
  try {
    const response = await fetch("/api/auth/me", {
      cache: "no-store",
      signal: AbortSignal.timeout(ANSWER_TIMEOUT_MS),
    });

    return response.status < 500;
  } catch {
    return false;
  }
}
