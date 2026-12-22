"use client";

import { useActionState } from "react";

import { PRIMARY_BUTTON_CLASS } from "@/components/ui/button-class";
import { FIELD_CLASS } from "@/components/ui/field-class";
import {
  type ProfileActionState,
  updateCurrentUserProfileAction,
} from "../actions";

const IDLE: ProfileActionState = { message: "", status: "idle" };

export function ProfileForm({
  fullName,
  phone,
}: {
  fullName: string;
  phone: string;
}) {
  // Isian disimpan di state, supaya yang sudah diketik tidak hilang saat server
  // menolaknya (React mengosongkan formulir setelah aksinya selesai).
  const [state, action, isPending] = useActionState(
    async (_state: ProfileFormState, formData: FormData) => ({
      ...(await updateCurrentUserProfileAction(IDLE, formData)),
      fullName: String(formData.get("fullName") ?? ""),
      phone: String(formData.get("phone") ?? ""),
    }),
    { ...IDLE, fullName, phone },
  );

  return (
    <form action={action} className="mt-4 flex flex-1 flex-col gap-4">
      <label className="grid gap-1.5 text-sm font-medium text-zinc-900">
        Nama lengkap
        <input
          autoComplete="name"
          className={FIELD_CLASS}
          defaultValue={state.fullName}
          maxLength={160}
          minLength={2}
          name="fullName"
          required
          type="text"
        />
      </label>
      <label className="grid gap-1.5 text-sm font-medium text-zinc-900">
        Nomor HP
        <input
          autoComplete="tel"
          className={FIELD_CLASS}
          defaultValue={state.phone}
          inputMode="tel"
          name="phone"
          placeholder="081234567890"
          type="tel"
        />
        <span className="text-xs font-normal text-zinc-500">
          Boleh dikosongkan. Dipakai admin untuk menghubungimu.
        </span>
      </label>
      <p
        aria-live="polite"
        className={`text-sm leading-6 empty:hidden ${state.status === "error" ? "text-red-700" : "text-emerald-700"}`}
      >
        {state.message}
      </p>
      <button
        className={`${PRIMARY_BUTTON_CLASS} mt-auto`}
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Menyimpan..." : "Simpan"}
      </button>
    </form>
  );
}

type ProfileFormState = ProfileActionState & {
  fullName: string;
  phone: string;
};
