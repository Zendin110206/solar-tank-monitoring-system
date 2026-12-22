import type { Metadata } from "next";
import {
  ArrowUpRight,
  type LucideIcon,
  Mail,
  MapPin,
  MessagesSquare,
  Send,
} from "lucide-react";

import { BrandPanel } from "@/components/dashboard/brand-panel";
import {
  DashboardPage,
  PageHeader,
} from "@/components/dashboard/dashboard-page";
import { Card, CardTitle } from "@/components/ui/card";
import { getRoleLabel } from "@/features/auth/domain/role-label";
import { requirePageUser } from "@web/backend/guards";
import { CopyMessageButton } from "./copy-message-button";
import { OpenChatButton } from "./open-chat-button";

export const metadata: Metadata = {
  title: "Kontak | FTM",
  description: "Cara meminta bantuan tentang FTM.",
};

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CONTACTS: {
  href?: string;
  icon: LucideIcon;
  label: string;
  value: string;
}[] = [
  {
    href: "https://t.me/Astraata",
    icon: Send,
    label: "Telegram",
    value: "@Astraata",
  },
  {
    href: "mailto:cmesurolajang@gmail.com",
    icon: Mail,
    label: "Email",
    value: "cmesurolajang@gmail.com",
  },
  { icon: MapPin, label: "Alamat", value: "STO Pasuruan" },
];

function ContactRow({
  href,
  icon: Icon,
  label,
  value,
}: (typeof CONTACTS)[number]) {
  const content = (
    <>
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-crimson/[0.08] text-brand-crimson">
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-zinc-500">{label}</span>
        <span className="block break-words text-sm font-semibold text-zinc-950">
          {value}
        </span>
      </span>
    </>
  );

  return href ? (
    <a
      className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-2 transition hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy-deep/40"
      href={href}
      rel="noreferrer"
      target="_blank"
    >
      {content}
      <ArrowUpRight
        aria-hidden="true"
        className="size-4 shrink-0 text-zinc-400 transition group-hover:text-brand-crimson"
      />
    </a>
  ) : (
    <div className="flex items-center gap-3 py-2">{content}</div>
  );
}

export default async function ContactPage() {
  const user = await requirePageUser();
  const message = [
    "Halo Pak Astra, saya butuh bantuan tentang FTM.",
    "",
    `Nama: ${user.fullName || user.username}`,
    `Akun: ${user.username} (${user.email}), ${getRoleLabel(user.role)}`,
    "",
    "Masalahnya: ",
    "STO atau alat: ",
    "Mulai terjadi pukul: ",
    "Yang sudah dicoba: ",
  ].join("\n");

  return (
    <DashboardPage width="narrow">
      <PageHeader
        description="Pilih cara yang paling mudah untukmu."
        title="Kontak"
      />
      <div className="grid min-w-0 gap-5 lg:grid-cols-2">
        <BrandPanel className="flex flex-col">
          <span className="grid size-11 place-items-center rounded-lg bg-white/10">
            <MessagesSquare aria-hidden="true" className="size-5.5" />
          </span>
          <h2 className="mt-4 text-lg font-semibold">Chat dengan admin</h2>
          <p className="mb-6 mt-1 max-w-sm text-sm leading-6 text-white/75">
            Tulis pertanyaanmu langsung di FTM. Balasan admin muncul di jendela
            yang sama.
          </p>
          <div className="mt-auto">
            <OpenChatButton />
          </div>
        </BrandPanel>
        <Card className="min-w-0">
          <CardTitle>Kontak langsung</CardTitle>
          <div className="mt-3 grid gap-1">
            {CONTACTS.map((contact) => (
              <ContactRow key={contact.label} {...contact} />
            ))}
          </div>
        </Card>
      </div>
      <Card className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-8">
        <div className="flex flex-col items-start">
          <CardTitle description="Lewat Telegram atau email, pakai isian ini supaya masalahnya langsung jelas. Lengkapi empat baris terakhirnya.">
            Contoh pesan
          </CardTitle>
          <div className="mt-4">
            <CopyMessageButton message={message} />
          </div>
        </div>
        <pre className="whitespace-pre-wrap break-words rounded-lg border border-dashed border-zinc-300 bg-zinc-50 px-4 py-3 font-sans text-sm leading-6 text-zinc-800">
          {message}
        </pre>
      </Card>
    </DashboardPage>
  );
}
