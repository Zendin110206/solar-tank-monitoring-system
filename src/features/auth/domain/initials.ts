// Dua huruf untuk lingkaran akun: awal kata pertama dan kedua, atau dua huruf
// pertama bila namanya hanya satu kata.
export function getInitials(name: string): string {
  const [first = "", second = ""] = name.trim().split(/\s+/);

  return (second ? `${first[0]}${second[0]}` : first.slice(0, 2)).toUpperCase();
}
