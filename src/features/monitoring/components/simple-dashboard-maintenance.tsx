"use client";

import { RotateCcw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";

import {
  cleanupDashboardTankAction,
  resetAllDashboardReadingsAction,
  resetDashboardTankReadingsAction,
  type DashboardAdminActionState,
} from "@/app/dashboard/actions";
import {
  AdminConfirmationDialog,
  type AdminConfirmationContent,
} from "@/app/dashboard/admin/_components/admin-confirmation-dialog";
import { FIELD_CLASS } from "@/components/ui/field-class";
import { ActionMessage } from "@/components/ui/message";
import {
  DELETE_TANK_CONFIRMATION,
  RESET_ALL_READINGS_CONFIRMATION,
  RESET_TANK_READINGS_CONFIRMATION,
} from "@/features/admin/domain/maintenance-confirmations";
import type { SimpleDashboardSite } from "../domain/simple-dashboard-model";

export type MaintenanceRequest =
  | { kind: "delete-tank"; site: SimpleDashboardSite }
  | { kind: "reset-all" }
  | { kind: "reset-tank"; site: SimpleDashboardSite };

const INITIAL_STATE: DashboardAdminActionState = {
  status: "idle",
  message: "",
};

const ACTIONS = {
  "delete-tank": cleanupDashboardTankAction,
  "reset-all": resetAllDashboardReadingsAction,
  "reset-tank": resetDashboardTankReadingsAction,
} as const;

function getContent(request: MaintenanceRequest): AdminConfirmationContent {
  if (request.kind === "delete-tank") {
    return {
      confirmLabel: "Ya, hapus STO ini",
      description: `Riwayat bacaan, perangkat, tangki, dan catatan kejadian ${request.site.name} (${request.site.code}) akan dihapus dan tidak bisa dikembalikan. Akun, template firmware, dan profil hardware tetap ada.`,
      eyebrow: "Hapus data",
      title: `Hapus ${request.site.name}?`,
      tone: "danger",
    };
  }

  if (request.kind === "reset-tank") {
    return {
      confirmLabel: "Kosongkan riwayat",
      description: `Semua bacaan ${request.site.name} (${request.site.code}) akan dihapus dan tidak bisa dikembalikan. STO, tangki, perangkat, dan paket firmware tetap ada.`,
      eyebrow: "Kosongkan riwayat",
      title: `Kosongkan riwayat ${request.site.name}?`,
      tone: "warning",
    };
  }

  return {
    confirmLabel: "Kosongkan semua",
    description:
      "Riwayat bacaan SEMUA STO akan dihapus dan tidak bisa dikembalikan. STO, tangki, perangkat, pengajuan, dan paket firmware tetap ada.",
    eyebrow: "Kosongkan riwayat",
    title: "Kosongkan riwayat semua STO?",
    tone: "warning",
  };
}

// Satu dialog untuk tiga aksi perawatan data. Server tetap memeriksa peran admin,
// token, dan frasa konfirmasinya.
export function SimpleDashboardMaintenanceDialog({
  csrfToken,
  onClose,
  request,
}: {
  csrfToken: string;
  onClose: () => void;
  request: MaintenanceRequest;
}) {
  const router = useRouter();
  const [typedConfirmation, setTypedConfirmation] = useState("");
  const [state, formAction, pending] = useActionState(
    ACTIONS[request.kind],
    INITIAL_STATE,
  );
  const needsTyping = request.kind === "reset-all";

  useEffect(() => {
    if (state.status !== "success") {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      onClose();
      router.refresh();
    }, 900);

    return () => window.clearTimeout(timeoutId);
  }, [onClose, router, state.status]);

  return (
    <AdminConfirmationDialog
      confirmation={getContent(request)}
      confirmDisabled={
        state.status === "success" ||
        (needsTyping && typedConfirmation !== RESET_ALL_READINGS_CONFIRMATION)
      }
      confirmIcon={
        request.kind === "delete-tank" ? (
          <Trash2 aria-hidden="true" className="size-4" />
        ) : (
          <RotateCcw aria-hidden="true" className="size-4" />
        )
      }
      formAction={formAction}
      onClose={onClose}
      pending={pending}
    >
      <input name="csrfToken" type="hidden" value={csrfToken} />
      {request.kind === "reset-all" ? (
        <label className="grid gap-2 text-sm font-semibold text-zinc-900">
          Ketik {RESET_ALL_READINGS_CONFIRMATION} untuk melanjutkan
          <input
            autoComplete="off"
            className={FIELD_CLASS}
            name="confirmation"
            onChange={(event) => setTypedConfirmation(event.target.value)}
            value={typedConfirmation}
          />
        </label>
      ) : (
        <>
          <input name="tankId" type="hidden" value={request.site.tankId} />
          <input
            name="siteLabel"
            type="hidden"
            value={`${request.site.name} (${request.site.code})`}
          />
          <input
            name="confirmation"
            type="hidden"
            value={
              request.kind === "delete-tank"
                ? DELETE_TANK_CONFIRMATION
                : RESET_TANK_READINGS_CONFIRMATION
            }
          />
        </>
      )}
      {state.status !== "idle" && state.message ? (
        <ActionMessage tone={state.status === "error" ? "danger" : "success"}>
          {state.message}
        </ActionMessage>
      ) : null}
    </AdminConfirmationDialog>
  );
}
