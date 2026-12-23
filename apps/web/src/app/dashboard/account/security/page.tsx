import type { Metadata } from "next";

import {
  DashboardPage,
  PageHeader,
} from "@/components/dashboard/dashboard-page";
import type { AuthSessionSummary } from "@/features/auth/types/auth";
import { requirePageUser } from "@web/backend/guards";
import { listCurrentUserSessions } from "@web/backend/sessions";
import { PasswordCard } from "./_components/password-card";
import { SessionsCard } from "./_components/sessions-card";
import { TelegramCard } from "./_components/telegram-card";

export const metadata: Metadata = {
  title: "Keamanan Akun | FTM",
  description: "Kata sandi, Telegram, dan sesi akun FTM-mu.",
};

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Sesi yang sudah berakhir tidak perlu tindakan, jadi tidak ditampilkan.
function isOpen(session: AuthSessionSummary): boolean {
  return !session.revokedAt && Date.parse(session.expiresAt) > Date.now();
}

export default async function AccountSecurityPage() {
  const user = await requirePageUser();
  const sessions = (await listCurrentUserSessions({ user })).filter(isOpen);

  return (
    <DashboardPage width="narrow">
      <PageHeader
        back={{ href: "/dashboard/profile", label: "Profil" }}
        description="Kata sandi, Telegram, dan tempat kamu sedang masuk."
        title="Keamanan Akun"
      />
      <div className="grid min-w-0 gap-5 lg:grid-cols-2">
        <PasswordCard />
        <div className="grid min-w-0 gap-5 lg:grid-rows-[auto_1fr]">
          <TelegramCard
            connectedAt={user.telegramVerifiedAt}
            isAdmin={user.role === "admin"}
          />
          <SessionsCard sessions={sessions} />
        </div>
      </div>
    </DashboardPage>
  );
}
