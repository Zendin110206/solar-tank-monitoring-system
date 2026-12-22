"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { SECONDARY_BUTTON_CLASS } from "@/components/ui/button-class";
import { Card, CardTitle } from "@/components/ui/card";
import type { AuthSessionSummary } from "@/features/auth/types/auth";
import { formatDateTimeJakarta } from "@/lib/format";
import { getProblem, requestJson } from "./request-json";
import { type Result, ResultText } from "./result-text";

export function SessionsCard({ sessions }: { sessions: AuthSessionSummary[] }) {
  const router = useRouter();
  const [endingId, setEndingId] = useState<string | null>(null);
  const [result, setResult] = useState<Result>(null);

  async function end(sessionId: string) {
    setEndingId(sessionId);
    setResult(null);

    try {
      await requestJson("/api/auth/sessions/revoke", { sessionId });
      setResult({ message: "Sesi itu sudah dikeluarkan.", status: "success" });
      router.refresh();
    } catch (cause) {
      setResult({ message: getProblem(cause), status: "error" });
    } finally {
      setEndingId(null);
    }
  }

  return (
    <Card className="min-w-0">
      <CardTitle description="Keluarkan sesi yang tidak kamu kenal, lalu ganti kata sandimu.">
        Tempat kamu masuk
      </CardTitle>
      <ul className="mt-4 divide-y divide-zinc-100">
        {sessions.map((session) => (
          <li
            className="flex items-center justify-between gap-4 py-3 first:pt-0"
            key={session.id}
          >
            <div className="min-w-0 text-sm">
              <p className="font-medium text-zinc-900">
                {session.current ? "Perangkat ini" : "Perangkat lain"}
              </p>
              <p className="leading-6 text-zinc-500">
                Terakhir dipakai {formatDateTimeJakarta(session.lastSeenAt)}
              </p>
            </div>
            {session.current ? null : (
              <button
                className={`${SECONDARY_BUTTON_CLASS} !h-9 shrink-0`}
                disabled={endingId !== null}
                onClick={() => void end(session.id)}
                type="button"
              >
                {endingId === session.id ? "Mengeluarkan..." : "Keluarkan"}
              </button>
            )}
          </li>
        ))}
      </ul>
      <ResultText result={result} />
    </Card>
  );
}
