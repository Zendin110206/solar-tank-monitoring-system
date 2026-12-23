"use client";

import { useActionState } from "react";

import { PRIMARY_BUTTON_CLASS } from "@/components/ui/button-class";
import { FIELD_CLASS } from "@/components/ui/field-class";
import { answerAlways, keepInputs } from "@/components/ui/form-action";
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
  const [state, action, isPending] = useActionState(
    answerAlways(updateCurrentUserProfileAction),
    IDLE,
  );

  return (
    <form
      className="mt-4 flex flex-1 flex-col gap-4"
      onSubmit={keepInputs(action)}
    >
      <label className="grid gap-1.5 text-sm font-medium text-zinc-900">
        Nama lengkap
        <input
          autoComplete="name"
          className={FIELD_CLASS}
          defaultValue={fullName}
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
          defaultValue={phone}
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
