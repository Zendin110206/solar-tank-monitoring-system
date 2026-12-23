import { redirect } from "next/navigation";

import { getCurrentSessionUser } from "@web/backend/session";

// Alamat utama langsung membuka halaman masuk, atau dashboard bagi yang sudah
// masuk. Bila backend belum menjawab, halaman masuk yang menjelaskannya.
export default async function Home() {
  const user = await getCurrentSessionUser().catch(() => null);

  redirect(user ? "/dashboard" : "/login");
}
