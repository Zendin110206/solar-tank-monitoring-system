"use client";

import { useCallback, useEffect, useState } from "react";

import { countUnread, isWaitingForAnswer } from "../domain/chat-messages";
import type { HelpdeskSessionBundle } from "../types/helpdesk";
import { HELPDESK_FORGET_EVENT, HELPDESK_TOKEN_KEY } from "./helpdesk-events";

// Panel terbuka: cepat. Panel tertutup: hanya selama jawaban masih ditunggu.
const OPEN_POLL_MS = 5_000;
const CLOSED_POLL_MS = 60_000;

const UNREACHABLE = "Server belum menjawab. Coba lagi sebentar lagi.";

class ChatNotFoundError extends Error {}

function getPagePath(): string {
  return `${window.location.pathname}${window.location.search}`;
}

async function requestChat(
  path: string,
  body?: Record<string, unknown>,
): Promise<HelpdeskSessionBundle> {
  const response = await fetch(path, {
    cache: "no-store",
    ...(body
      ? {
          body: JSON.stringify({ ...body, pagePath: getPagePath() }),
          headers: { "Content-Type": "application/json" },
          method: "POST",
        }
      : {}),
  }).catch(() => {
    throw new Error(UNREACHABLE);
  });
  const payload = (await response.json().catch(() => null)) as {
    data?: HelpdeskSessionBundle;
    error?: string;
  } | null;

  if (response.status === 404) {
    throw new ChatNotFoundError();
  }

  if (!response.ok || !payload?.data) {
    throw new Error(payload?.error ?? UNREACHABLE);
  }

  return payload.data;
}

export type HelpdeskChat = ReturnType<typeof useHelpdeskChat>;

export function useHelpdeskChat(isOpen: boolean) {
  const [bundle, setBundle] = useState<HelpdeskSessionBundle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [seenCount, setSeenCount] = useState(0);
  const sessionToken = bundle?.sessionToken ?? null;

  const applyBundle = useCallback((next: HelpdeskSessionBundle) => {
    window.localStorage.setItem(HELPDESK_TOKEN_KEY, next.sessionToken);
    setBundle(next);
    setError(null);
  }, []);

  const forget = useCallback(() => {
    window.localStorage.removeItem(HELPDESK_TOKEN_KEY);
    setBundle(null);
    setError(null);
    setSeenCount(0);
  }, []);

  const connect = useCallback(async () => {
    setIsConnecting(true);
    setError(null);

    try {
      applyBundle(
        await requestChat("/api/helpdesk/session", {
          sessionToken: window.localStorage.getItem(HELPDESK_TOKEN_KEY),
        }),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : UNREACHABLE);
    } finally {
      setIsConnecting(false);
    }
  }, [applyBundle]);

  const startOver = useCallback(async () => {
    forget();
    await connect();
  }, [connect, forget]);

  const send = useCallback(
    async (message: string): Promise<boolean> => {
      setIsSending(true);
      setError(null);

      try {
        applyBundle(
          await requestChat("/api/helpdesk/messages", {
            message,
            sessionToken,
          }),
        );
        return true;
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : UNREACHABLE);
        return false;
      } finally {
        setIsSending(false);
      }
    },
    [applyBundle, sessionToken],
  );

  const messages = bundle?.messages ?? [];
  const isClosed = bundle?.session.status === "closed";
  const pollMs = isClosed
    ? null
    : isOpen
      ? OPEN_POLL_MS
      : isWaitingForAnswer(messages)
        ? CLOSED_POLL_MS
        : null;

  useEffect(() => {
    if (!sessionToken || pollMs === null) {
      return;
    }

    const intervalId = window.setInterval(async () => {
      if (document.visibilityState !== "visible") {
        return;
      }

      try {
        applyBundle(
          await requestChat(
            `/api/helpdesk/messages?${new URLSearchParams({ sessionToken })}`,
          ),
        );
      } catch (cause) {
        if (cause instanceof ChatNotFoundError) {
          // Obrolannya milik orang lain atau sudah tidak ada.
          if (isOpen) {
            void startOver();
          } else {
            forget();
          }
        } else {
          setError(cause instanceof Error ? cause.message : UNREACHABLE);
        }
      }
    }, pollMs);

    return () => window.clearInterval(intervalId);
  }, [applyBundle, forget, isOpen, pollMs, sessionToken, startOver]);

  useEffect(() => {
    window.addEventListener(HELPDESK_FORGET_EVENT, forget);

    return () => window.removeEventListener(HELPDESK_FORGET_EVENT, forget);
  }, [forget]);

  return {
    connect,
    error,
    isClosed,
    isConnecting,
    isSending,
    markSeen: useCallback(
      () => setSeenCount(messages.length),
      [messages.length],
    ),
    messages,
    send,
    sessionCode: bundle?.session.sessionCode ?? null,
    startOver,
    unreadCount: isOpen ? 0 : countUnread(messages, seenCount),
  };
}
