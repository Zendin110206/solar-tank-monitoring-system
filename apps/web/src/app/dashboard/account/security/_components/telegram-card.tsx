"use client";

import { ExternalLink, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "@/components/ui/button-class";
import { Card, CardTitle } from "@/components/ui/card";
import type { AuthSessionUser } from "@/features/auth/types/auth";
import { formatDateTimeJakarta } from "@/lib/format";
import { getProblem, requestJson } from "./request-json";
import { type Result, ResultText } from "./result-text";

type BindingStart = { deepLink?: string | null; token?: string };

export function TelegramCard({
  connectedAt,
  isAdmin,
}: {
  connectedAt: string | null;
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [binding, setBinding] = useState<BindingStart | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [result, setResult] = useState<Result>(null);

  async function run(step: () => Promise<void>) {
    setIsPending(true);
    setResult(null);

    try {
      await step();
    } catch (cause) {
      setResult({ message: getProblem(cause), status: "error" });
    } finally {
      setIsPending(false);
    }
  }

  const start = () =>
    run(async () => {
      setBinding(
        await requestJson<BindingStart>("/api/auth/telegram/bind/start", {}),
      );
    });
  const check = () =>
    run(async () => {
      const { user } = await requestJson<{ user: AuthSessionUser }>(
        "/api/auth/me",
      );

      if (user.telegramVerifiedAt) {
        setBinding(null);
        router.refresh();
      } else {
        setResult({
          message:
            "Belum terhubung. Kirim dulu pesannya ke bot, lalu periksa lagi.",
          status: "error",
        });
      }
    });

  return (
    <Card className="min-w-0">
      <CardTitle
        description={
          isAdmin
            ? "Bot FTM memberi tahu kamu saat ada permintaan akses atau perangkat baru."
            : "Bot FTM bisa menunjukkan keadaan akunmu dan tautan ke dashboard."
        }
      >
        Telegram
      </CardTitle>
      {connectedAt ? (
        <p className="mt-4 text-sm leading-6 text-zinc-700">
          <span className="font-semibold text-emerald-700">Terhubung</span>{" "}
          sejak {formatDateTimeJakarta(connectedAt)} WIB.
        </p>
      ) : (
        <div className="mt-4 grid gap-4">
          {binding ? (
            <ol className="grid gap-3 text-sm leading-6 text-zinc-700">
              <li>
                1.{" "}
                {binding.deepLink ? (
                  <a
                    className="inline-flex items-center gap-1 font-semibold text-brand-navy-deep underline-offset-4 hover:underline"
                    href={binding.deepLink}
                    rel="noreferrer"
                    target="_blank"
                  >
                    Buka bot Telegram FTM
                    <ExternalLink aria-hidden="true" className="size-3.5" />
                  </a>
                ) : (
                  "Buka bot Telegram FTM"
                )}
                , lalu tekan Start.
              </li>
              {binding.token ? (
                <li>
                  2. Bila tidak ada tombol Start, kirim pesan ini:
                  <code className="mt-1 block break-all rounded-lg bg-zinc-100 px-3 py-2 text-xs text-zinc-950">
                    /start {binding.token}
                  </code>
                </li>
              ) : null}
            </ol>
          ) : (
            <p className="text-sm leading-6 text-zinc-600">Belum terhubung.</p>
          )}
          <button
            className={binding ? SECONDARY_BUTTON_CLASS : PRIMARY_BUTTON_CLASS}
            disabled={isPending}
            onClick={() => void (binding ? check() : start())}
            type="button"
          >
            {binding ? null : <Send aria-hidden="true" className="size-4" />}
            {isPending
              ? "Tunggu sebentar..."
              : binding
                ? "Sudah, periksa sekarang"
                : "Hubungkan Telegram"}
          </button>
        </div>
      )}
      <div className="mt-2">
        <ResultText result={result} />
      </div>
    </Card>
  );
}
