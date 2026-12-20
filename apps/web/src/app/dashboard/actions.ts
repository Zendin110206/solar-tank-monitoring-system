"use server";

import { runBackendAction } from "@web/backend/client";
import type { DashboardAdminActionState } from "@/backend/actions/dashboard";
export type { DashboardAdminActionState } from "@/backend/actions/dashboard";

export async function cleanupDashboardTankAction(
  _state: DashboardAdminActionState,
  formData: FormData,
): Promise<DashboardAdminActionState> {
  return runBackendAction<DashboardAdminActionState>(
    "dashboard.cleanupDashboardTankAction",
    formData,
  );
}

export async function resetDashboardTankReadingsAction(
  _state: DashboardAdminActionState,
  formData: FormData,
): Promise<DashboardAdminActionState> {
  return runBackendAction<DashboardAdminActionState>(
    "dashboard.resetDashboardTankReadingsAction",
    formData,
  );
}

export async function resetAllDashboardReadingsAction(
  _state: DashboardAdminActionState,
  formData: FormData,
): Promise<DashboardAdminActionState> {
  return runBackendAction<DashboardAdminActionState>(
    "dashboard.resetAllDashboardReadingsAction",
    formData,
  );
}
