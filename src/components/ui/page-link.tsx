"use client";

import Link, { useLinkStatus } from "next/link";
import { type ComponentProps, useState } from "react";
import { createPortal } from "react-dom";

// Garis merah tipis di atas layar selama halaman tujuan belum datang. Muncul
// setelah jeda singkat (lihat globals.css), jadi tidak berkedip saat jaringannya
// cepat.
function PendingBar() {
  const { pending } = useLinkStatus();

  return pending
    ? createPortal(
        <span aria-hidden="true" className="page-pending" />,
        document.body,
      )
    : null;
}

// Tautan antarhalaman dashboard. Bawaan Next.js menyiapkan setiap tautan yang
// terlihat di layar: 22 permintaan ke server setiap kali dashboard dibuka, hampir
// semuanya untuk halaman yang tidak pernah dibuka. Tautan ini baru menyiapkan
// halamannya saat ditunjuk, disentuh, atau dicapai dengan papan ketik.
export function PageLink({
  children,
  onFocus,
  onPointerEnter,
  ...linkProps
}: Omit<ComponentProps<typeof Link>, "prefetch">) {
  const [isLikelyNext, setIsLikelyNext] = useState(false);

  return (
    <Link
      {...linkProps}
      onFocus={(event) => {
        setIsLikelyNext(true);
        onFocus?.(event);
      }}
      onPointerEnter={(event) => {
        setIsLikelyNext(true);
        onPointerEnter?.(event);
      }}
      prefetch={isLikelyNext ? null : false}
    >
      {children}
      <PendingBar />
    </Link>
  );
}
