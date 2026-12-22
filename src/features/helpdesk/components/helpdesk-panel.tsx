"use client";

import { LoaderCircle, Send, X } from "lucide-react";
import Image from "next/image";
import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "@/components/ui/button-class";
import { formatClockTime } from "@/lib/format";
import { groupMessagesByDay, isOwnMessage } from "../domain/chat-messages";
import type { HelpdeskMessage } from "../types/helpdesk";
import type { HelpdeskChat } from "./use-helpdesk-chat";

const MAX_MESSAGE_LENGTH = 1500;
// Awal kalimat untuk pertanyaan yang paling sering, supaya orang tidak mulai dari
// kotak kosong.
const STARTERS = [
  { label: "Alat offline", text: "Alat di STO ... offline sejak pukul ..." },
  {
    label: "Angka tangki terasa salah",
    text: "Isi tangki di STO ... tampil ...%, padahal saat diukur ...",
  },
  {
    label: "Tidak bisa masuk",
    text: "Saya tidak bisa masuk ke FTM karena ...",
  },
] as const;

function Message({ message }: { message: HelpdeskMessage }) {
  if (message.senderType === "system") {
    return (
      <p className="mx-auto max-w-[85%] text-center text-xs leading-5 text-zinc-500">
        {message.body}
      </p>
    );
  }

  const isOwn = isOwnMessage(message);

  return (
    <article className={`flex flex-col ${isOwn ? "items-end" : "items-start"}`}>
      {isOwn ? null : (
        <p className="mb-1 text-xs font-semibold text-zinc-600">
          {message.senderLabel}
        </p>
      )}
      <p
        className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm leading-6 ${
          isOwn
            ? "rounded-br-md bg-brand-navy-deep text-white"
            : "rounded-bl-md border border-zinc-200 bg-white text-zinc-900"
        }`}
      >
        {message.body}
      </p>
      <time
        className="mt-1 text-xs tabular-nums text-zinc-500"
        dateTime={message.createdAt}
      >
        {formatClockTime(Date.parse(message.createdAt))}
      </time>
    </article>
  );
}

export function HelpdeskPanel({
  chat,
  onClose,
}: {
  chat: HelpdeskChat;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const isConnected = chat.sessionCode !== null && chat.error === null;
  const hasOwnMessage = chat.messages.some(isOwnMessage);
  const days = groupMessagesByDay(chat.messages, new Date());

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [chat.messages.length]);

  useEffect(() => {
    // Di HP, papan ketik tidak langsung menutupi layar saat panel dibuka.
    if (window.matchMedia("(pointer: fine)").matches) {
      inputRef.current?.focus();
    }
  }, []);

  async function submit() {
    const message = draft.trim();

    if (message && !chat.isSending && (await chat.send(message))) {
      setDraft("");
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      void submit();
    }
  }

  return (
    <section
      aria-label="Bantuan FTM"
      className="flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white text-zinc-950 shadow-2xl shadow-zinc-900/20 sm:h-[min(36rem,calc(100dvh_-_2rem))] sm:w-[min(24rem,calc(100vw_-_2rem))] sm:flex-none"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          onClose();
        }
      }}
      role="dialog"
    >
      <header className="flex shrink-0 items-center gap-3 bg-brand-navy-deep px-4 py-3 text-white">
        <Image
          alt=""
          className="size-10 rounded-lg bg-white p-1"
          height={40}
          src="/logo/android-icon-192x192.png"
          width={40}
        />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold">Bantuan FTM</h2>
          <p className="flex items-center gap-1.5 truncate text-xs text-white/75">
            <span
              aria-hidden="true"
              className={`size-2 shrink-0 rounded-full ${
                isConnected
                  ? "bg-emerald-400"
                  : chat.error
                    ? "bg-amber-400"
                    : "bg-white/40"
              }`}
            />
            {isConnected
              ? `Tersambung · ${chat.sessionCode}`
              : chat.error
                ? "Belum tersambung"
                : "Menyambungkan"}
          </p>
        </div>
        <button
          aria-label="Tutup bantuan"
          className="grid size-10 shrink-0 place-items-center rounded-lg text-white/80 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          onClick={onClose}
          type="button"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain bg-zinc-50 px-4 py-4">
        {hasOwnMessage ? null : (
          <div>
            <p className="text-lg font-semibold text-brand-navy-deep">
              Ada yang bisa dibantu?
            </p>
            <p className="mt-1 text-sm leading-6 text-zinc-600">
              Tulis pertanyaanmu. Admin FTM membalas di sini, jadi biarkan
              halamannya terbuka atau buka lagi nanti.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {STARTERS.map((starter) => (
                <button
                  className="min-h-9 rounded-lg border border-zinc-300 bg-white px-3 text-sm font-medium text-zinc-700 transition hover:border-brand-navy-deep hover:text-brand-navy-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy-deep/40"
                  key={starter.label}
                  onClick={() => {
                    setDraft(starter.text);
                    inputRef.current?.focus();
                  }}
                  type="button"
                >
                  {starter.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {hasOwnMessage
          ? days.map((day) => (
              <div className="flex flex-col gap-3" key={day.label}>
                <p className="text-center text-xs font-medium text-zinc-500">
                  {day.label}
                </p>
                {day.messages.map((message) => (
                  <Message key={message.id} message={message} />
                ))}
              </div>
            ))
          : null}
        <div ref={endRef} />
      </div>

      {chat.error ? (
        <div
          className="flex shrink-0 items-center justify-between gap-3 border-t border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900"
          role="alert"
        >
          <p>{chat.error}</p>
          {chat.sessionCode === null ? (
            <button
              className="shrink-0 rounded font-semibold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-700/40"
              onClick={() => void chat.connect()}
              type="button"
            >
              Coba lagi
            </button>
          ) : null}
        </div>
      ) : null}

      {chat.isClosed ? (
        <div className="shrink-0 border-t border-zinc-200 bg-white p-3">
          <p className="text-sm text-zinc-600">
            Obrolan ini sudah ditutup admin.
          </p>
          <button
            className={`mt-2 w-full ${SECONDARY_BUTTON_CLASS}`}
            onClick={() => void chat.startOver()}
            type="button"
          >
            Mulai obrolan baru
          </button>
        </div>
      ) : (
        <form
          className="flex shrink-0 items-end gap-2 border-t border-zinc-200 bg-white p-3"
          onSubmit={handleSubmit}
        >
          <label className="sr-only" htmlFor="pesan-bantuan">
            Pesan untuk admin FTM
          </label>
          <textarea
            className="field-sizing-content max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-lg border border-zinc-300 px-3 py-2.5 text-sm leading-6 outline-none transition placeholder:text-zinc-400 focus:border-brand-navy-deep focus:ring-2 focus:ring-brand-navy-deep/15"
            id="pesan-bantuan"
            maxLength={MAX_MESSAGE_LENGTH}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Tulis pesan"
            ref={inputRef}
            rows={1}
            value={draft}
          />
          <button
            aria-label="Kirim pesan"
            className={`${PRIMARY_BUTTON_CLASS} w-11 shrink-0 !px-0`}
            disabled={chat.isSending || chat.isConnecting || !draft.trim()}
            type="submit"
          >
            {chat.isSending ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-5 animate-spin motion-reduce:animate-none"
              />
            ) : (
              <Send aria-hidden="true" className="size-5" />
            )}
          </button>
        </form>
      )}
    </section>
  );
}
