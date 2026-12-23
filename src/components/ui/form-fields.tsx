"use client";

import {
  type InputHTMLAttributes,
  type ReactNode,
  useEffect,
  useId,
  useRef,
} from "react";

import { FIELD_CLASS } from "./field-class";

type FieldProps = {
  children: (field: { describedBy?: string; id: string }) => ReactNode;
  // Pesan dari server untuk kolom ini.
  error?: string;
  hint?: string;
  label: string;
};

export function Field({ children, error, hint, label }: FieldProps) {
  const id = useId();
  const note = error ?? hint;

  return (
    <div className="flex min-w-0 flex-col gap-1.5 text-sm">
      <label className="font-medium text-zinc-900" htmlFor={id}>
        {label}
      </label>
      {children({ describedBy: note ? `${id}-note` : undefined, id })}
      {note ? (
        <p
          className={`text-xs leading-5 ${error ? "font-medium text-red-700" : "text-zinc-500"}`}
          id={`${id}-note`}
        >
          {note}
        </p>
      ) : null}
    </div>
  );
}

const ERROR_CLASS =
  "!border-red-400 focus:!border-red-600 focus:!ring-red-600/10";

export function getFieldClass(error: string | undefined): string {
  return error ? `${FIELD_CLASS} ${ERROR_CLASS}` : FIELD_CLASS;
}

export function TextField({
  error,
  hint,
  label,
  ...inputProps
}: Omit<FieldProps, "children"> &
  Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "id">) {
  return (
    <Field error={error} hint={hint} label={label}>
      {({ describedBy, id }) => (
        <input
          {...inputProps}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          className={getFieldClass(error)}
          id={id}
          type="text"
        />
      )}
    </Field>
  );
}

// Kolom angka dengan satuan di dalam kotaknya, supaya orang tidak mengisi meter
// di kolom sentimeter. Selama `invalidMessage` terisi, browser menolak pengiriman
// dan menampilkan pesan itu di kolomnya.
export function NumberField({
  error,
  hint,
  invalidMessage = "",
  label,
  onValueChange,
  unit,
  ...inputProps
}: Omit<FieldProps, "children"> &
  Omit<
    InputHTMLAttributes<HTMLInputElement>,
    "className" | "id" | "onChange" | "type"
  > & {
    invalidMessage?: string;
    onValueChange?: (value: string) => void;
    unit?: string;
  }) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.setCustomValidity(invalidMessage);
  }, [invalidMessage]);

  return (
    <Field error={error} hint={hint} label={label}>
      {({ describedBy, id }) => (
        <div className="relative">
          <input
            inputMode="decimal"
            min="0"
            step="0.01"
            {...inputProps}
            aria-describedby={
              [describedBy, inputProps["aria-describedby"]]
                .filter(Boolean)
                .join(" ") || undefined
            }
            aria-invalid={error || invalidMessage ? true : undefined}
            className={`${getFieldClass(error || invalidMessage || undefined)} [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${unit ? "pr-14" : ""}`}
            id={id}
            onChange={(event) => onValueChange?.(event.target.value)}
            ref={inputRef}
            type="number"
          />
          {unit ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-sm text-zinc-500"
            >
              {unit}
            </span>
          ) : null}
        </div>
      )}
    </Field>
  );
}
