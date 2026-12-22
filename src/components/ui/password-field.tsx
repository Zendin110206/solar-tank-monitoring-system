"use client";

import { Eye, EyeOff } from "lucide-react";
import { type InputHTMLAttributes, useId, useState } from "react";

import { FIELD_CLASS } from "./field-class";

// Kolom kata sandi di halaman dashboard dengan tombol tampil/sembunyi.
export function PasswordField({
  hint,
  label,
  ...inputProps
}: Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "id" | "type"> & {
  hint?: string;
  label: string;
}) {
  const id = useId();
  const [isVisible, setIsVisible] = useState(false);
  const Icon = isVisible ? EyeOff : Eye;

  return (
    <div className="grid gap-1.5 text-sm">
      <label className="font-medium text-zinc-900" htmlFor={id}>
        {label}
      </label>
      <div className="relative">
        <input
          {...inputProps}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className={`${FIELD_CLASS} pr-12`}
          id={id}
          type={isVisible ? "text" : "password"}
        />
        <button
          aria-label={`${isVisible ? "Sembunyikan" : "Tampilkan"} ${label.toLowerCase()}`}
          aria-pressed={isVisible}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg text-zinc-500 transition hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-navy-deep/40"
          onClick={() => setIsVisible((current) => !current)}
          type="button"
        >
          <Icon aria-hidden="true" className="size-4.5" />
        </button>
      </div>
      {hint ? (
        <p className="text-xs text-zinc-500" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}
