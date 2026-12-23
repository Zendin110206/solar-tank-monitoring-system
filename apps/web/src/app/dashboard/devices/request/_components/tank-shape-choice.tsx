"use client";

import type { ReactNode } from "react";

import type { TankShape } from "@/features/monitoring/types/monitoring";

const SHAPES: {
  drawing: ReactNode;
  hint: string;
  label: string;
  value: TankShape;
}[] = [
  {
    drawing: (
      <>
        <path d="M8 18 20 8h36L44 18Z" />
        <path d="M44 18 56 8v22L44 40Z" />
        <path d="M8 18h36v22H8Z" />
      </>
    ),
    hint: "Diukur panjang, lebar, dan tingginya.",
    label: "Tangki balok",
    value: "rectangular",
  },
  {
    drawing: (
      <>
        <path d="M14 10h36c5 0 8 6 8 14s-3 14-8 14H14" />
        <ellipse cx="14" cy="24" rx="8" ry="14" />
      </>
    ),
    hint: "Tabung tidur. Diukur panjang dan diameternya.",
    label: "Tangki silinder",
    value: "horizontal-cylinder",
  },
];

export function TankShapeChoice({
  onChange,
  value,
}: {
  onChange: (value: TankShape) => void;
  value: TankShape;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-sm font-medium text-zinc-900">
        Bentuk tangki
      </legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {SHAPES.map((shape) => (
          <label
            className="flex cursor-pointer items-center gap-4 rounded-lg border border-zinc-300 bg-white p-4 text-sm transition hover:border-zinc-400 has-checked:border-brand-navy-deep has-checked:bg-brand-navy-deep/[0.04] has-checked:ring-1 has-checked:ring-brand-navy-deep has-focus-visible:ring-4 has-focus-visible:ring-brand-navy-deep/20"
            key={shape.value}
          >
            <input
              checked={shape.value === value}
              className="sr-only"
              name="tankShape"
              onChange={() => onChange(shape.value)}
              type="radio"
              value={shape.value}
            />
            <svg
              aria-hidden="true"
              className={`h-12 w-16 shrink-0 ${shape.value === value ? "fill-brand-crimson/10 stroke-brand-crimson" : "fill-zinc-100 stroke-zinc-500"}`}
              strokeLinejoin="round"
              strokeWidth="1.75"
              viewBox="0 0 64 48"
            >
              {shape.drawing}
            </svg>
            <span className="min-w-0">
              <span className="block font-semibold text-zinc-950">
                {shape.label}
              </span>
              <span className="block leading-6 text-zinc-500">
                {shape.hint}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
