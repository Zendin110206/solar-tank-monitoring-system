import { NextResponse } from "next/server";

const ENTITIES: Record<string, string> = {
  '"': "&quot;",
  "&": "&amp;",
  "'": "&#39;",
  "<": "&lt;",
  ">": "&gt;",
};

const escapeHtml = (value: string) =>
  value.replace(/["&'<>]/g, (character) => ENTITIES[character] ?? character);

// Orang yang membuka sebuah alamat API langsung di browser, misalnya dari tautan
// di email. Program lain tetap mendapat JSON.
export function wantsHtml(request: Request): boolean {
  return request.headers.get("accept")?.includes("text/html") ?? false;
}

// Halaman kecil tanpa berkas lain, karena dijawab langsung oleh alamat API.
export function htmlMessage({
  link,
  message,
  status,
  title,
}: {
  link: { href: string; label: string };
  message: string;
  status: number;
  title: string;
}): NextResponse {
  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} | FTM</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f5faf8;color:#18181b;font:16px/1.6 system-ui,sans-serif}
main{max-width:28rem;padding:1.5rem}
h1{margin:0;color:#0c1c37;font-size:1.5rem;line-height:1.3}
p{margin:.75rem 0 1.5rem;color:#52525b}
a{display:inline-block;padding:.65rem 1rem;border-radius:.5rem;background:#b1052a;color:#fff;font-weight:600;text-decoration:none}
</style>
</head>
<body><main><h1>${escapeHtml(title)}</h1><p>${escapeHtml(message)}</p><a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a></main></body>
</html>`;

  return new NextResponse(html, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/html; charset=utf-8",
    },
    status,
  });
}
