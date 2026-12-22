"use client";

import { LoaderCircle, Minus, Plus, RotateCw } from "lucide-react";
import {
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "@/components/ui/button-class";
import {
  fitCrop,
  getPhotoScale,
  MAX_ZOOM,
  type PhotoCrop,
  rotateCrop,
  START_CROP,
  zoomCrop,
} from "@/features/auth/domain/photo-crop";
import { PHOTO_CONTENT_TYPE } from "@/features/auth/domain/profile-photo";
import { getProblem, requestJson } from "../../account/request-json";
import { renderPhoto } from "./render-photo";

// Sisi bingkai di layar. Muat di HP selebar 320 piksel.
const FRAME_PX = 256;
const KEY_STEP_PX = 8;
const ZOOM_STEP = 0.2;

const ARROWS: Record<string, [x: number, y: number]> = {
  ArrowDown: [0, KEY_STEP_PX],
  ArrowLeft: [-KEY_STEP_PX, 0],
  ArrowRight: [KEY_STEP_PX, 0],
  ArrowUp: [0, -KEY_STEP_PX],
};

type Point = { x: number; y: number };

const getDistance = ([first, second]: Point[]) =>
  first && second ? Math.hypot(first.x - second.x, first.y - second.y) : 0;

export function PhotoEditor({
  image,
  onClose,
  onSaved,
}: {
  image: HTMLImageElement;
  onClose: () => void;
  onSaved: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const [crop, setCrop] = useState<PhotoCrop>(START_CROP);
  const [isSaving, setIsSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const photo = { height: image.naturalHeight, width: image.naturalWidth };
  const scale = getPhotoScale(photo, FRAME_PX, crop.zoom);

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  const move = (x: number, y: number) =>
    setCrop((current) =>
      fitCrop(
        { ...current, x: current.x + x, y: current.y + y },
        photo,
        FRAME_PX,
      ),
    );
  const zoomTo = (getZoom: (zoom: number) => number) =>
    setCrop((current) =>
      zoomCrop(current, getZoom(current.zoom), photo, FRAME_PX),
    );

  // Roda tetikus memperbesar foto, bukan menggulir halaman. React memasang
  // pendengarnya sebagai pasif, jadi dipasang sendiri.
  useEffect(() => {
    const frame = frameRef.current;
    const size = { height: image.naturalHeight, width: image.naturalWidth };

    function handleWheel(event: WheelEvent) {
      event.preventDefault();
      setCrop((current) =>
        zoomCrop(
          current,
          current.zoom * Math.exp(-event.deltaY / 500),
          size,
          FRAME_PX,
        ),
      );
    }

    frame?.addEventListener("wheel", handleWheel, { passive: false });
    return () => frame?.removeEventListener("wheel", handleWheel);
  }, [image]);

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
  }

  // Satu jari menggeser; dua jari memperbesar.
  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const before = pointers.current.get(event.pointerId);

    if (!before) {
      return;
    }

    const distance = getDistance([...pointers.current.values()]);
    const now = { x: event.clientX, y: event.clientY };
    pointers.current.set(event.pointerId, now);

    if (distance > 0) {
      const ratio = getDistance([...pointers.current.values()]) / distance;
      zoomTo((zoom) => zoom * ratio);
    } else {
      move(now.x - before.x, now.y - before.y);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const arrow = ARROWS[event.key];

    if (arrow) {
      event.preventDefault();
      move(...arrow);
    }
  }

  async function save() {
    setIsSaving(true);
    setProblem(null);

    try {
      await requestJson("/api/auth/me/photo", {
        body: await renderPhoto(image, crop, FRAME_PX),
        headers: { "Content-Type": PHOTO_CONTENT_TYPE },
        method: "PUT",
      });
      onSaved();
    } catch (cause) {
      setProblem(getProblem(cause));
      setIsSaving(false);
    }
  }

  return (
    <dialog
      aria-labelledby="photo-editor-title"
      className="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-xl bg-white p-5 text-zinc-950 shadow-2xl backdrop:bg-zinc-950/50 backdrop:backdrop-blur-sm"
      onCancel={(event) => {
        event.preventDefault();
        if (!isSaving) {
          onClose();
        }
      }}
      ref={dialogRef}
    >
      <h2 className="text-lg font-semibold" id="photo-editor-title">
        Atur foto profil
      </h2>
      <p className="mt-1 text-sm leading-6 text-zinc-600">
        Geser dan perbesar sampai wajahnya pas di dalam lingkaran.
      </p>

      <div
        aria-label="Posisi foto. Geser dengan tombol panah."
        className="relative mx-auto mt-4 cursor-grab touch-none select-none overflow-hidden rounded-lg bg-zinc-900 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-navy-deep/30 active:cursor-grabbing"
        onKeyDown={handleKeyDown}
        onPointerCancel={(event) => pointers.current.delete(event.pointerId)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => pointers.current.delete(event.pointerId)}
        ref={frameRef}
        role="group"
        style={{ height: FRAME_PX, width: FRAME_PX }}
        tabIndex={0}
      >
        {/* Berkas ini masih di browser (blob:), jadi tidak lewat next/image. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          alt=""
          className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
          draggable={false}
          height={photo.height}
          src={image.src}
          style={{
            transform: `translate(-50%, -50%) translate(${crop.x}px, ${crop.y}px) rotate(${crop.rotation}deg) scale(${scale})`,
          }}
          width={photo.width}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-white shadow-[0_0_0_999px_rgb(9_9_11/0.6)]"
        />
      </div>

      <div className="mx-auto mt-4 flex max-w-64 items-center gap-2">
        <button
          aria-label="Perkecil"
          className="grid size-9 shrink-0 place-items-center rounded-lg text-zinc-600 transition hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy-deep/40"
          onClick={() => zoomTo((zoom) => zoom - ZOOM_STEP)}
          type="button"
        >
          <Minus aria-hidden="true" className="size-4" />
        </button>
        <input
          aria-label="Pembesaran foto"
          className="h-9 min-w-0 flex-1 cursor-pointer accent-brand-crimson"
          max={MAX_ZOOM}
          min={1}
          onChange={(event) => {
            const zoom = Number(event.target.value);
            zoomTo(() => zoom);
          }}
          step={0.01}
          type="range"
          value={crop.zoom}
        />
        <button
          aria-label="Perbesar"
          className="grid size-9 shrink-0 place-items-center rounded-lg text-zinc-600 transition hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy-deep/40"
          onClick={() => zoomTo((zoom) => zoom + ZOOM_STEP)}
          type="button"
        >
          <Plus aria-hidden="true" className="size-4" />
        </button>
        <button
          aria-label="Putar seperempat putaran"
          className="grid size-9 shrink-0 place-items-center rounded-lg text-zinc-600 transition hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy-deep/40"
          onClick={() =>
            setCrop((current) => rotateCrop(current, photo, FRAME_PX))
          }
          title="Putar"
          type="button"
        >
          <RotateCw aria-hidden="true" className="size-4" />
        </button>
      </div>

      <p
        aria-live="polite"
        className="mt-3 text-sm leading-6 text-red-700 empty:hidden"
      >
        {problem}
      </p>

      <div className="mt-5 grid grid-cols-2 gap-2">
        <button
          className={SECONDARY_BUTTON_CLASS}
          disabled={isSaving}
          onClick={onClose}
          type="button"
        >
          Batal
        </button>
        <button
          className={PRIMARY_BUTTON_CLASS}
          disabled={isSaving}
          onClick={() => void save()}
          type="button"
        >
          {isSaving ? (
            <LoaderCircle
              aria-hidden="true"
              className="size-4 animate-spin motion-reduce:animate-none"
            />
          ) : null}
          {isSaving ? "Menyimpan..." : "Simpan foto"}
        </button>
      </div>
    </dialog>
  );
}
