"use client";

import { MoreHorizontal } from "lucide-react";
import { type ReactNode, useState } from "react";

import { useDashboardPopover } from "@/components/dashboard/use-dashboard-popover";

export type ActionMenuItem = {
  icon: ReactNode;
  isDangerous?: boolean;
  label: string;
  onSelect: () => void;
};

// Tinggi satu baris menu dan jarak atas bawahnya, untuk memperkirakan apakah menu
// muat di bawah tombolnya.
const ITEM_HEIGHT = 40;
const MENU_SPACE = 24;

// Tombol titik tiga untuk aksi yang jarang dipakai atau berisiko, supaya tidak
// memenuhi halaman. Klik di luar menu atau Escape menutupnya. Di dekat tepi bawah
// layar menunya membuka ke atas.
export function ActionMenu({
  className = "",
  items,
  label,
  size = "md",
}: {
  className?: string;
  items: readonly ActionMenuItem[];
  label: string;
  size?: "md" | "sm";
}) {
  const { close, isOpen, rootRef, toggle, triggerRef } = useDashboardPopover();
  const [opensUp, setOpensUp] = useState(false);

  function handleToggle() {
    const button = triggerRef.current?.getBoundingClientRect();
    const height = items.length * ITEM_HEIGHT + MENU_SPACE;

    setOpensUp(
      button !== undefined &&
        window.innerHeight - button.bottom < height &&
        button.top > height,
    );
    toggle();
  }

  return (
    <div className={`relative ${className}`} ref={rootRef}>
      <button
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label={label}
        className={`grid place-items-center text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-navy-deep/15 ${
          size === "md"
            ? "size-11 rounded-lg border border-zinc-300 bg-white shadow-xs"
            : "size-8 rounded-md"
        }`}
        onClick={handleToggle}
        ref={triggerRef}
        title={label}
        type="button"
      >
        <MoreHorizontal aria-hidden="true" className="size-5" />
      </button>
      {isOpen ? (
        <div
          className={`dashboard-pop absolute right-0 z-30 w-max min-w-52 max-w-[calc(100vw-2rem)] rounded-lg border border-zinc-200 bg-white p-1.5 shadow-lg shadow-zinc-950/10 ${
            opensUp ? "bottom-full mb-1.5" : "top-full mt-1.5"
          }`}
          role="menu"
        >
          {items.map((item) => (
            <button
              className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-left text-sm font-medium transition focus-visible:outline-none ${
                item.isDangerous
                  ? "text-red-700 hover:bg-red-50 focus-visible:bg-red-50"
                  : "text-zinc-700 hover:bg-zinc-100 focus-visible:bg-zinc-100"
              }`}
              key={item.label}
              onClick={() => {
                close();
                item.onSelect();
              }}
              role="menuitem"
              type="button"
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
