"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

import { PRIMARY_BUTTON_CLASS } from "@/components/ui/button-class";
import { Card, CardTitle } from "@/components/ui/card";
import { PasswordField } from "@/components/ui/password-field";
import { getProblem, requestJson } from "./request-json";
import { type Result, ResultText } from "./result-text";

export function PasswordCard() {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [result, setResult] = useState<Result>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setResult(null);

    if (fields.get("password") !== fields.get("confirmPassword")) {
      setResult({
        message: "Ulangan kata sandi barunya belum sama.",
        status: "error",
      });
      return;
    }

    setIsPending(true);

    try {
      await requestJson("/api/auth/password/change", {
        confirmPassword: fields.get("confirmPassword"),
        currentPassword: fields.get("currentPassword"),
        password: fields.get("password"),
      });
      form.reset();
      setResult({
        message:
          "Kata sandi sudah diganti. Sesi di tempat lain ikut dikeluarkan.",
        status: "success",
      });
      router.refresh();
    } catch (cause) {
      setResult({ message: getProblem(cause), status: "error" });
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Card className="min-w-0">
      <CardTitle description="Setelah diganti, sesi di tempat lain otomatis keluar.">
        Kata sandi
      </CardTitle>
      <form
        className="mt-4 grid gap-4"
        onSubmit={(event) => void handleSubmit(event)}
      >
        <PasswordField
          autoComplete="current-password"
          label="Kata sandi sekarang"
          name="currentPassword"
          required
        />
        <PasswordField
          autoComplete="new-password"
          hint="Minimal 10 karakter."
          label="Kata sandi baru"
          minLength={10}
          name="password"
          required
        />
        <PasswordField
          autoComplete="new-password"
          label="Ulangi kata sandi baru"
          minLength={10}
          name="confirmPassword"
          required
        />
        <button
          className={PRIMARY_BUTTON_CLASS}
          disabled={isPending}
          type="submit"
        >
          {isPending ? "Menyimpan..." : "Ganti kata sandi"}
        </button>
        <ResultText result={result} />
      </form>
    </Card>
  );
}
