export type Result = { message: string; status: "error" | "success" } | null;

// Hasil aksi di kartu yang sama dengan tombolnya. Wilayahnya selalu ada supaya
// pesan baru dibacakan pembaca layar.
export function ResultText({ result }: { result: Result }) {
  return (
    <p
      aria-live="polite"
      className={
        result
          ? `text-sm leading-6 ${result.status === "success" ? "text-emerald-700" : "text-red-700"}`
          : "sr-only"
      }
    >
      {result?.message}
    </p>
  );
}
