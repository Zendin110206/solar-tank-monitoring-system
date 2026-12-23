"use client";

import { Check, UserPlus, X } from "lucide-react";
import { useState } from "react";

import {
  APPROVE_BUTTON_CLASS,
  REJECT_BUTTON_CLASS,
} from "@/components/ui/button-class";
import { UserAvatar } from "@/features/auth/components/user-avatar";
import { formatDateTimeJakarta } from "@/lib/format";
import type { listPendingAccessRequests } from "@web/backend/users";
import { AdminConfirmationDialog } from "../../_components/admin-confirmation-dialog";
import {
  type Report,
  useReportedAction,
} from "../../_components/reported-action";
import {
  approveAccessRequestAction,
  rejectAccessRequestAction,
  resendUserVerificationEmailAction,
} from "../actions";
import { RoleBadge } from "./role-badge";

export type AccessRequest = Awaited<
  ReturnType<typeof listPendingAccessRequests>
>[number];

function AccessRequestCard({
  csrfToken,
  report,
  request,
}: {
  csrfToken: string;
  report: Report;
  request: AccessRequest;
}) {
  const [isRejecting, setIsRejecting] = useState(false);
  const [, approve, isApproving] = useReportedAction(
    approveAccessRequestAction,
    report,
  );
  const [, reject, isRejectPending] = useReportedAction(
    rejectAccessRequestAction,
    (result) => {
      report(result);
      setIsRejecting(false);
    },
  );
  const [, resend, isResending] = useReportedAction(
    resendUserVerificationEmailAction,
    report,
  );
  const isBusy = isApproving || isRejectPending || isResending;
  const fields = (
    <>
      <input name="csrfToken" type="hidden" value={csrfToken} />
      <input name="accessRequestId" type="hidden" value={request.id} />
      <input name="targetUserId" type="hidden" value={request.user.id} />
    </>
  );

  return (
    <li className="@container min-w-0 rounded-lg border border-amber-200 bg-white shadow-xs">
      <div className="flex h-full flex-col gap-4 p-4 @3xl:flex-row @3xl:items-center @3xl:gap-8">
        <div className="grid min-w-0 gap-4 @3xl:flex-1">
          <div className="grid gap-4 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] @3xl:items-center">
            <div className="flex min-w-0 items-center gap-3">
              <UserAvatar name={request.user.fullName} tone="waiting" />
              <div className="min-w-0 flex-1">
                <p className="break-words font-semibold leading-6 text-zinc-950">
                  {request.user.fullName}
                </p>
                <p className="break-words text-sm text-zinc-500">
                  {request.user.email}
                </p>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-zinc-500">Meminta peran</dt>
                <dd className="mt-1">
                  <RoleBadge role={request.requestedRole} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Dikirim</dt>
                <dd className="mt-1 leading-6 text-zinc-900">
                  {formatDateTimeJakarta(request.createdAt)}
                </dd>
              </div>
            </dl>
          </div>
          {request.accessReason ? (
            <blockquote className="break-words border-l-2 border-amber-300 pl-3 text-sm leading-6 text-zinc-700">
              {request.accessReason}
            </blockquote>
          ) : null}
          {request.user.emailVerifiedAt ? null : (
            <form
              action={resend}
              className="flex flex-wrap items-center gap-x-2 text-sm leading-6 text-amber-800"
            >
              {fields}
              Emailnya belum dikonfirmasi.
              <button
                className="font-semibold underline underline-offset-4 disabled:opacity-60"
                disabled={isBusy}
                type="submit"
              >
                {isResending ? "Mengirim..." : "Kirim lagi emailnya"}
              </button>
            </form>
          )}
        </div>
        <div className="mt-auto grid grid-cols-2 gap-2 pt-1 @3xl:mt-0 @3xl:w-64 @3xl:shrink-0 @3xl:pt-0">
          <button
            className={REJECT_BUTTON_CLASS}
            disabled={isBusy}
            onClick={() => setIsRejecting(true)}
            type="button"
          >
            <X aria-hidden="true" className="size-4" />
            Tolak
          </button>
          <form action={approve}>
            {fields}
            <button
              className={`${APPROVE_BUTTON_CLASS} w-full`}
              disabled={isBusy}
              type="submit"
            >
              <Check aria-hidden="true" className="size-4" />
              {isApproving ? "Menyetujui..." : "Setujui"}
            </button>
          </form>
        </div>
      </div>
      {isRejecting ? (
        <AdminConfirmationDialog
          confirmation={{
            confirmLabel: "Tolak",
            description:
              "Akunnya menjadi nonaktif dan tidak bisa masuk. Kamu masih bisa mengaktifkannya nanti.",
            title: `Tolak permintaan ${request.user.fullName}?`,
            tone: "danger",
          }}
          confirmIcon={<X aria-hidden="true" className="size-4" />}
          formAction={reject}
          onClose={() => setIsRejecting(false)}
          pending={isRejectPending}
        >
          {fields}
        </AdminConfirmationDialog>
      ) : null}
    </li>
  );
}

export function AccessRequests({
  csrfToken,
  report,
  requests,
}: {
  csrfToken: string;
  report: Report;
  requests: AccessRequest[];
}) {
  if (requests.length === 0) {
    return null;
  }

  return (
    <section className="min-w-0 rounded-xl border border-amber-200 bg-amber-50 p-5">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-amber-200/70 text-amber-900">
          <UserPlus aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 className="font-semibold text-zinc-950">
            {requests.length} orang meminta akses
          </h2>
          <p className="text-sm leading-6 text-amber-900/80">
            Belum bisa masuk ke FTM sampai kamu setujui.
          </p>
        </div>
      </div>
      <ul className="mt-4 grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,26rem),1fr))]">
        {requests.map((request) => (
          <AccessRequestCard
            csrfToken={csrfToken}
            key={request.id}
            report={report}
            request={request}
          />
        ))}
      </ul>
    </section>
  );
}
