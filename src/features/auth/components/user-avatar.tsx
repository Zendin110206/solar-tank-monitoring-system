import Image from "next/image";

import { getInitials } from "../domain/initials";
import { PHOTO_SIZE_PX } from "../domain/profile-photo";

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

// Lingkaran akun berisi foto, atau inisial nama bila belum ada foto. Di daftar
// pengguna, warnanya membedakan admin (navy) dari petugas dan dari akun yang belum
// atau tidak aktif.
export function UserAvatar({
  className = "",
  name,
  photoUrl,
  size = "md",
  tone = "navy",
}: {
  className?: string;
  name: string;
  photoUrl?: string | null;
  size?: keyof typeof SIZE_CLASS;
  tone?: UserAvatarTone;
}) {
  return (
    <span
      aria-hidden="true"
      className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full font-semibold ${TONE_CLASS[tone]} ${SIZE_CLASS[size]} ${className}`}
    >
      {getInitials(name)}
      {photoUrl ? (
        <Image
          alt=""
          className="absolute inset-0 size-full object-cover"
          height={PHOTO_SIZE_PX}
          src={photoUrl}
          unoptimized
          width={PHOTO_SIZE_PX}
        />
      ) : null}
    </span>
  );
}
