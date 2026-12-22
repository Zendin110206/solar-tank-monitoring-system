import type { Metadata } from "next";
import { KeyRound } from "lucide-react";
import Link from "next/link";

import { BrandPanel } from "@/components/dashboard/brand-panel";
import {
  DashboardPage,
  PageHeader,
} from "@/components/dashboard/dashboard-page";
import { SECONDARY_BUTTON_CLASS } from "@/components/ui/button-class";
import { Card, CardTitle } from "@/components/ui/card";
import { InfoList } from "@/components/ui/info-list";
import { UserAvatar } from "@/features/auth/components/user-avatar";
import { getRoleLabel } from "@/features/auth/domain/role-label";
import { requirePageUser } from "@web/backend/guards";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = {
  title: "Profil | FTM",
  description: "Nama, nomor HP, dan data akun FTM-mu.",
};

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default async function ProfilePage() {
  const user = await requirePageUser();

  return (
    <DashboardPage width="narrow">
      <PageHeader
        description="Nama dan nomor yang dilihat admin dan rekan kerjamu di FTM."
        title="Profil"
      />
      <BrandPanel>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <UserAvatar
            className="ring-4 ring-white/20"
            name={user.fullName}
            size="lg"
            tone="light"
          />
          <div className="min-w-0 flex-1">
            <p className="break-words text-xl font-semibold sm:text-2xl">
              {user.fullName}
            </p>
            <p className="mt-1 break-words text-sm text-white/75">
              {getRoleLabel(user.role)}, {user.email}
            </p>
          </div>
        </div>
      </BrandPanel>
      <div className="grid min-w-0 gap-5 lg:grid-cols-2">
        <Card className="flex min-w-0 flex-col">
          <CardTitle>Data diri</CardTitle>
          <ProfileForm fullName={user.fullName} phone={user.phone ?? ""} />
        </Card>
        <Card className="flex min-w-0 flex-col">
          <CardTitle>Akun</CardTitle>
          <div className="mt-4">
            <InfoList
              items={[
                { label: "Email", value: user.email },
                { label: "Nama pengguna", value: user.username },
                { label: "Peran", value: getRoleLabel(user.role) },
                {
                  label: "Telegram",
                  value: user.telegramVerifiedAt
                    ? "Terhubung"
                    : "Belum terhubung",
                },
              ]}
            />
          </div>
          <p className="mb-5 mt-3 text-sm leading-6 text-zinc-500">
            Email atau nama pengguna dipakai untuk masuk. Perannya diatur admin.
          </p>
          <Link
            className={`${SECONDARY_BUTTON_CLASS} mt-auto`}
            href="/dashboard/account/security"
          >
            <KeyRound aria-hidden="true" className="size-4" />
            Atur keamanan akun
          </Link>
        </Card>
      </div>
    </DashboardPage>
  );
}
