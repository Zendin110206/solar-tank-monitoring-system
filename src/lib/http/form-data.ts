// Pembantu membaca isian formulir di server action.

export function getRequiredFormValue(formData: FormData, key: string): string {
  const value = String(formData.get(key) ?? "").trim();

  if (!value) {
    throw new Error("Data aksi admin belum lengkap.");
  }

  return value;
}

// Angka dengan titik atau koma desimal. NaN bila kosong atau bukan angka.
export function parseDecimal(text: string): number {
  const cleanText = text.trim();
  return cleanText ? Number(cleanText.replace(",", ".")) : Number.NaN;
}
