"use client";

import { Camera, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ChangeEvent, useRef, useState } from "react";

import { UserAvatar } from "@/features/auth/components/user-avatar";
import { getProblem, requestJson } from "../../account/request-json";
import { PhotoEditor } from "./photo-editor";
import { openPhoto } from "./render-photo";

const BUTTON_CLASS =
  "inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40 disabled:opacity-60";

export function ProfilePhoto({
  detail,
  name,
  photoUrl,
}: {
  detail: string;
  name: string;
  photoUrl: string | null;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Dikosongkan supaya berkas yang sama bisa dipilih lagi.
    event.target.value = "";
    setProblem(null);

    if (file) {
      await openPhoto(file).then(setImage, (cause: unknown) =>
        setProblem(getProblem(cause)),
      );
    }
  }

  function closeEditor() {
    if (image) {
      URL.revokeObjectURL(image.src);
    }

    setImage(null);
  }

  async function remove() {
    setIsRemoving(true);
    setProblem(null);

    try {
      await requestJson("/api/auth/me/photo", { method: "DELETE" });
      router.refresh();
    } catch (cause) {
      setProblem(getProblem(cause));
    } finally {
      setIsRemoving(false);
    }
  }

  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
      <UserAvatar
        className="ring-4 ring-white/20"
        name={name}
        photoUrl={photoUrl}
        size="lg"
        tone="light"
      />
      <div className="min-w-0 flex-1">
        <p className="break-words text-xl font-semibold sm:text-2xl">{name}</p>
        <p className="mt-1 break-words text-sm text-white/75">{detail}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            accept="image/jpeg,image/png,image/webp"
            aria-label="Pilih berkas foto"
            className="sr-only"
            onChange={(event) => void handleFile(event)}
            ref={inputRef}
            tabIndex={-1}
            type="file"
          />
          <button
            className={`${BUTTON_CLASS} bg-white text-brand-navy-deep hover:bg-zinc-100`}
            onClick={() => inputRef.current?.click()}
            type="button"
          >
            <Camera aria-hidden="true" className="size-4" />
            {photoUrl ? "Ganti foto" : "Tambah foto"}
          </button>
          {photoUrl ? (
            <button
              className={`${BUTTON_CLASS} text-white hover:bg-white/10`}
              disabled={isRemoving}
              onClick={() => void remove()}
              type="button"
            >
              <Trash2 aria-hidden="true" className="size-4" />
              {isRemoving ? "Menghapus..." : "Hapus foto"}
            </button>
          ) : null}
        </div>
        <p
          aria-live="polite"
          className="mt-2 text-sm leading-6 text-red-200 empty:hidden"
        >
          {problem}
        </p>
      </div>
      {image ? (
        <PhotoEditor
          image={image}
          onClose={closeEditor}
          onSaved={() => {
            closeEditor();
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}
