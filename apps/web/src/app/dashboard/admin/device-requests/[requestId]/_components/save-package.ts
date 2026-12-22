const DEFAULT_FILENAME = "paket-firmware.zip";

// Mengunduh paket lewat sesi admin (tanpa token di alamat) dan menyimpannya
// sebagai berkas. Mengembalikan pesan untuk admin bila gagal.
export async function savePackage({
  csrfToken,
  requestId,
}: {
  csrfToken: string;
  requestId: string;
}): Promise<string | null> {
  const body = new FormData();
  body.set("csrfToken", csrfToken);
  body.set("requestId", requestId);

  try {
    const response = await fetch("/api/device-packages/admin-download", {
      body,
      method: "POST",
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      return payload?.error ?? "Paket belum bisa diunduh. Coba lagi.";
    }

    const address = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = address;
    link.download =
      /filename="([^"]+)"/.exec(
        response.headers.get("content-disposition") ?? "",
      )?.[1] ?? DEFAULT_FILENAME;
    link.click();
    // Browser perlu waktu untuk mulai menyimpan sebelum alamatnya dilepas.
    window.setTimeout(() => URL.revokeObjectURL(address), 60_000);

    return null;
  } catch {
    return "Server belum menjawab. Coba lagi sebentar lagi.";
  }
}
