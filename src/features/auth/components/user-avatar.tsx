import { getInitials } from "../domain/initials";

const SIZE_CLASS = {
  lg: "size-24 text-3xl",
  md: "size-10 text-sm sm:size-11",
} as const;

const TONE_CLASS = {
  light: "bg-white text-brand-navy-deep",
  muted: "bg-zinc-200 text-zinc-600",
  navy: "bg-brand-navy-deep text-white",
  soft: "bg-brand-navy-deep/[0.08] text-brand-navy-deep",
  waiting: "bg-amber-200/70 text-amber-900",
} as const;

export type UserAvatarTone = keyof typeof TONE_CLASS;

// Lingkaran akun berisi inisial nama. Di daftar pengguna, warnanya membedakan
// admin (navy) dari petugas dan dari akun yang belum atau tidak aktif.
export function UserAvatar({
  className = "",
  name,
  size = "md",
  tone = "navy",
}: {
  className?: string;
  name: string;
  size?: keyof typeof SIZE_CLASS;
  tone?: UserAvatarTone;
}) {
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center overflow-hidden rounded-full font-semibold ${TONE_CLASS[tone]} ${SIZE_CLASS[size]} ${className}`}
    >
      {getInitials(name)}
    </span>
  );
}
