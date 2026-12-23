"use client";

import { MessageCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { HELPDESK_FORGET_EVENT, HELPDESK_OPEN_EVENT } from "./helpdesk-events";
import { HelpdeskPanel } from "./helpdesk-panel";
import { useHelpdeskChat } from "./use-helpdesk-chat";

const OPEN_FRAME_CLASS =
  "fixed inset-x-3 bottom-[calc(0.75rem_+_env(safe-area-inset-bottom))] top-[calc(0.75rem_+_env(safe-area-inset-top))] z-50 flex flex-col items-stretch sm:inset-auto sm:top-auto sm:bottom-[calc(1rem_+_env(safe-area-inset-bottom))] sm:right-[calc(1rem_+_env(safe-area-inset-right))] sm:max-w-[calc(100vw_-_2rem)] sm:items-end";
const CLOSED_FRAME_CLASS =
  "fixed bottom-[calc(1rem_+_env(safe-area-inset-bottom))] right-[calc(1rem_+_env(safe-area-inset-right))] z-50";

// Tombol bulat di pojok kanan bawah beserta jendela obrolannya.
export function HelpdeskWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const chat = useHelpdeskChat(isOpen);
  const { connect, markSeen, sessionCode, unreadCount } = chat;

  const open = useCallback(() => {
    setIsOpen(true);

    if (sessionCode === null) {
      void connect();
    }
  }, [connect, sessionCode]);

  // Kartu bantuan di sidebar dashboard membuka obrolan yang sama; keluar dari
  // akun menutupnya.
  useEffect(() => {
    const close = () => setIsOpen(false);
    window.addEventListener(HELPDESK_OPEN_EVENT, open);
    window.addEventListener(HELPDESK_FORGET_EVENT, close);

    return () => {
      window.removeEventListener(HELPDESK_OPEN_EVENT, open);
      window.removeEventListener(HELPDESK_FORGET_EVENT, close);
    };
  }, [open]);

  return (
    <div
      className={isOpen ? OPEN_FRAME_CLASS : CLOSED_FRAME_CLASS}
      data-helpdesk-widget=""
    >
      {isOpen ? (
        <HelpdeskPanel
          chat={chat}
          onClose={() => {
            markSeen();
            setIsOpen(false);
          }}
        />
      ) : (
        <button
          aria-label={
            unreadCount > 0
              ? `Buka bantuan, ${unreadCount} balasan baru`
              : "Buka bantuan"
          }
          className="relative grid size-14 place-items-center rounded-full bg-brand-navy-deep text-white shadow-lg shadow-zinc-950/20 transition hover:bg-brand-navy focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-navy-deep/30"
          onClick={open}
          type="button"
        >
          <MessageCircle aria-hidden="true" className="size-6" />
          {unreadCount > 0 ? (
            <span className="absolute -right-0.5 -top-0.5 grid size-5 place-items-center rounded-full bg-brand-crimson text-xs font-semibold tabular-nums ring-2 ring-white">
              {Math.min(unreadCount, 9)}
            </span>
          ) : null}
        </button>
      )}
    </div>
  );
}
