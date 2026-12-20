import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import type { AuthSessionUser } from "@/features/auth/types/auth";
import { getCurrentSessionUser } from "./session";
import {
  buildDashboardNextPath,
  buildLoginRedirectPath,
} from "@/features/auth/domain/auth-redirect";

async function getCurrentDashboardNextPath(): Promise<string> {
  try {
    const headerStore = await headers();

    return buildDashboardNextPath(
      headerStore.get("x-solar-tank-pathname"),
      headerStore.get("x-solar-tank-search") ?? "",
    );
  } catch {
    return "/dashboard";
  }
}

export async function requirePageUser(): Promise<AuthSessionUser> {
  const user = await getCurrentSessionUser();

  if (!user) {
    redirect(buildLoginRedirectPath(await getCurrentDashboardNextPath()));
  }

  return user;
}

export async function requirePageAdmin(): Promise<AuthSessionUser> {
  const user = await requirePageUser();

  if (user.role !== "admin") {
    redirect("/unauthorized");
  }

  return user;
}
