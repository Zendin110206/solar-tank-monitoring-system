"use client";

import type { KeyboardEvent, ReactNode } from "react";
import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { STATUS_BADGE_CLASS } from "@/components/ui/status-tone";
import {
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "@/components/ui/button-class";

export type AdminConfirmationTone = "danger" | "primary" | "warning";

export type AdminConfirmationContent = {
  confirmLabel: string;
  description: ReactNode;
  // Nama STO atau orang yang dikenai, bila judulnya belum menyebutkannya.
  subject?: string;
  title: string;
  tone?: AdminConfirmationTone;
};

type AdminConfirmationDialogBaseProps = {
  children?: ReactNode;
  confirmation: AdminConfirmationContent;
  // Tombol konfirmasi tetap mati, misalnya sampai frasa pengaman diketik.
  confirmDisabled?: boolean;
  confirmIcon?: ReactNode;
  onClose: () => void;
  pending: boolean;
};

type AdminConfirmationDialogFormProps = AdminConfirmationDialogBaseProps & {
  formAction: (formData: FormData) => void;
  onConfirm?: never;
};

type AdminConfirmationDialogCallbackProps = AdminConfirmationDialogBaseProps & {
  formAction?: never;
  onConfirm: () => void;
};

type AdminConfirmationDialogProps =
  AdminConfirmationDialogFormProps | AdminConfirmationDialogCallbackProps;

const DANGER_BUTTON_CLASS =
  "inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 text-sm font-semibold text-white transition hover:bg-red-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-600/25 disabled:cursor-not-allowed disabled:opacity-60";

const TONE_CLASS: Record<
  AdminConfirmationTone,
  { button: string; icon: string }
> = {
  danger: { button: DANGER_BUTTON_CLASS, icon: STATUS_BADGE_CLASS.danger },
  primary: { button: PRIMARY_BUTTON_CLASS, icon: STATUS_BADGE_CLASS.neutral },
  warning: { button: PRIMARY_BUTTON_CLASS, icon: STATUS_BADGE_CLASS.warning },
};

export function AdminConfirmationDialog(props: AdminConfirmationDialogProps) {
  const {
    children,
    confirmation,
    confirmDisabled = false,
    confirmIcon,
    onClose,
    pending,
  } = props;
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const classes = TONE_CLASS[confirmation.tone ?? "danger"];

  useEffect(() => {
    const activeElement =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";
    cancelButtonRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      activeElement?.focus();
    };
  }, []);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && !pending) {
      event.preventDefault();
      onClose();
      return;
    }

    if (event.key !== "Tab") {
      return;
    }

    const focusableElements = Array.from(
      dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ) ?? [],
    );
    const firstElement = focusableElements[0];
    const lastElement = focusableElements.at(-1);

    if (!firstElement || !lastElement) {
      event.preventDefault();
      return;
    }

    if (event.shiftKey && document.activeElement === firstElement) {
      event.preventDefault();
      lastElement.focus();
    } else if (!event.shiftKey && document.activeElement === lastElement) {
      event.preventDefault();
      firstElement.focus();
    }
  }

  const actionContent = (
    <>
      {children}
      <div className="grid gap-2 sm:grid-cols-2">
        <button
          className={SECONDARY_BUTTON_CLASS}
          disabled={pending}
          onClick={onClose}
          ref={cancelButtonRef}
          type="button"
        >
          Batal
        </button>
        <button
          className={classes.button}
          disabled={pending || confirmDisabled}
          onClick={"onConfirm" in props ? props.onConfirm : undefined}
          type={"formAction" in props ? "submit" : "button"}
        >
          {confirmIcon}
          {pending ? "Memproses..." : confirmation.confirmLabel}
        </button>
      </div>
    </>
  );

  return createPortal(
    <div
      className="fixed inset-0 z-[80] grid place-items-center bg-zinc-950/40 px-4 py-6 backdrop-blur-sm"
      onKeyDown={handleKeyDown}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !pending) {
          onClose();
        }
      }}
      role="presentation"
    >
      <section
        aria-busy={pending}
        aria-describedby={descriptionId}
        aria-labelledby={titleId}
        aria-modal="true"
        className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-5 shadow-2xl shadow-zinc-950/20"
        ref={dialogRef}
        role="dialog"
        style={{
          animation:
            "login-shell-enter 180ms cubic-bezier(0.22, 1, 0.36, 1) both",
        }}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-4">
            <span
              className={`grid size-11 shrink-0 place-items-center rounded-full ring-1 ${classes.icon}`}
            >
              {confirmIcon}
            </span>
            <div className="min-w-0 pt-0.5">
              <h2
                className="text-lg font-semibold leading-6 text-zinc-950"
                id={titleId}
              >
                {confirmation.title}
              </h2>
              {confirmation.subject ? (
                <p className="mt-0.5 text-sm text-zinc-500">
                  {confirmation.subject}
                </p>
              ) : null}
            </div>
          </div>
          <button
            aria-label="Tutup dialog konfirmasi"
            className="grid size-9 shrink-0 place-items-center rounded-lg text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-zinc-600/15 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={pending}
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>

        <p className="mt-4 text-sm leading-6 text-zinc-600" id={descriptionId}>
          {confirmation.description}
        </p>

        {"formAction" in props ? (
          <form action={props.formAction} className="mt-5 grid gap-3">
            {actionContent}
          </form>
        ) : (
          <div className="mt-5 grid gap-3">{actionContent}</div>
        )}
      </section>
    </div>,
    document.body,
  );
}
