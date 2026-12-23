"use client";

import { CircleCheck, LoaderCircle, Plus, Send } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import {
  type FormEvent,
  type ReactNode,
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
} from "react";

import { BrandPanel } from "@/components/dashboard/brand-panel";
import {
  LIGHT_BUTTON_CLASS,
  PRIMARY_BUTTON_CLASS,
} from "@/components/ui/button-class";
import { Card } from "@/components/ui/card";
import {
  Field,
  getFieldClass,
  NumberField,
  TextField,
} from "@/components/ui/form-fields";
import { SelectField } from "@/components/ui/select-field";
import {
  checkSensorReference,
  MIN_SENSOR_REFERENCE_CM,
} from "@/features/devices/domain/sensor-reference";
import {
  calculateDeviceRequestCapacityLiter,
  calculateOperationalConsumptionLiterPerHour,
  LOAD_UNIT_LABELS,
} from "@/features/devices/domain/tank-calculation";
import {
  FTM_REGIONAL_OPTIONS,
  FTM_WILAYAH_OPTIONS,
} from "@/features/monitoring/domain/location-taxonomy";
import type {
  LoadPowerUnit,
  MonitoringHardwareProfile,
  TankShape,
} from "@/features/monitoring/types/monitoring";
import { formatNumber } from "@/lib/format";
import {
  createDeviceRequestAction,
  type DeviceRequestFormState,
} from "../actions";
import { SensorReferenceFigure } from "./sensor-reference-figure";
import { TankShapeChoice } from "./tank-shape-choice";

const IDLE: DeviceRequestFormState = { message: "", status: "idle" };

// Server yang tidak menjawab menjadi pesan di formulir, bukan halaman galat,
// supaya isiannya tidak hilang.
async function sendRequest(
  state: DeviceRequestFormState,
  formData: FormData,
): Promise<DeviceRequestFormState> {
  try {
    return await createDeviceRequestAction(state, formData);
  } catch (cause) {
    unstable_rethrow(cause);
    return {
      message:
        "Server belum menjawab. Isianmu masih ada di sini. Lihat dulu daftar pengajuan di bawah; bila belum tercatat, kirim lagi.",
      status: "error",
    };
  }
}

function toPositiveNumber(value: string): number | undefined {
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function Step({
  children,
  description,
  number,
  title,
}: {
  children: ReactNode;
  description: string;
  number: number;
  title: string;
}) {
  return (
    <Card className="min-w-0">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-navy-deep text-sm font-semibold text-white"
        >
          {number}
        </span>
        <div className="min-w-0">
          <h2 className="font-semibold leading-8 text-zinc-950">{title}</h2>
          <p className="text-sm leading-6 text-zinc-500">{description}</p>
        </div>
      </div>
      <div className="mt-5 grid gap-5">{children}</div>
    </Card>
  );
}

function Metric({
  label,
  unit,
  value,
}: {
  label: string;
  unit: string;
  value: number | null;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-white/70">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold tabular-nums">
        {value === null ? (
          <span className="text-base font-normal text-white/60">
            isi ukurannya dulu
          </span>
        ) : (
          <>
            {formatNumber(value, value < 100 ? 1 : 0)}{" "}
            <span className="text-base font-medium text-white/80">{unit}</span>
          </>
        )}
      </dd>
    </div>
  );
}

function SentNotice({
  onRestart,
  requesterEmail,
  result,
}: {
  onRestart: () => void;
  requesterEmail: string;
  result: DeviceRequestFormState;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
    window.scrollTo({ top: 0 });
  }, []);

  return (
    <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-6">
      <div className="flex items-start gap-4">
        <CircleCheck
          aria-hidden="true"
          className="mt-0.5 size-7 shrink-0 text-emerald-700"
        />
        <div className="min-w-0">
          <h2
            className="text-lg font-semibold text-emerald-950 outline-none"
            ref={headingRef}
            tabIndex={-1}
          >
            Pengajuan terkirim
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-emerald-900">
            Admin memeriksanya dulu. Setelah disetujui, tautan paket programnya
            dikirim ke <span className="break-all">{requesterEmail}</span>.
          </p>
          {result.requestCode ? (
            <p className="mt-2 break-all text-sm font-medium text-emerald-950">
              Kode pengajuan: {result.requestCode}
            </p>
          ) : null}
          {result.issues && result.issues.length > 0 ? (
            <div className="mt-4 rounded-lg bg-white/70 px-4 py-3 text-sm leading-6 text-amber-900">
              <p className="font-semibold">Mungkin ditanyakan admin:</p>
              <ul className="list-disc pl-5">
                {result.issues.map((issue) => (
                  <li key={`${issue.field}-${issue.message}`}>
                    {issue.message}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <button
            className={`mt-5 ${PRIMARY_BUTTON_CLASS}`}
            onClick={onRestart}
            type="button"
          >
            <Plus aria-hidden="true" className="size-4" />
            Ajukan perangkat lain
          </button>
        </div>
      </div>
    </section>
  );
}

function RequestFields({
  hardwareProfiles,
  requesterEmail,
  onRestart,
}: {
  hardwareProfiles: MonitoringHardwareProfile[];
  onRestart: () => void;
  requesterEmail: string;
}) {
  const [result, submit, isPending] = useActionState(sendRequest, IDLE);
  const formRef = useRef<HTMLFormElement>(null);
  const [tankShape, setTankShape] = useState<TankShape>("rectangular");
  const [length, setLength] = useState("");
  const [width, setWidth] = useState("");
  const [height, setHeight] = useState("");
  const [diameter, setDiameter] = useState("");
  const [reference, setReference] = useState("");
  const [load, setLoad] = useState("");
  const [loadUnit, setLoadUnit] = useState<LoadPowerUnit>("kw");
  const [engine, setEngine] = useState("");
  const [cosPhi, setCosPhi] = useState("0.8");
  const errors = new Map(
    result.status === "error"
      ? result.issues?.map((issue) => [issue.field, issue.message])
      : [],
  );
  const profiles = hardwareProfiles.filter(
    (profile) =>
      profile.supportedTankShape === "any" ||
      profile.supportedTankShape === tankShape,
  );
  const isBox = tankShape === "rectangular";
  const tankHeight = toPositiveNumber(isBox ? height : diameter);
  // Pesannya baru muncul setelah kolomnya diisi; kolom kosong ditolak browser.
  const referenceCheck = reference
    ? checkSensorReference({
        diameterCm: toPositiveNumber(diameter),
        heightCm: toPositiveNumber(height),
        sensorMountHeightCm: toPositiveNumber(reference),
        tankShape,
      })
    : null;
  const capacity = calculateDeviceRequestCapacityLiter({
    diameterCm: toPositiveNumber(diameter),
    heightCm: toPositiveNumber(height),
    lengthCm: toPositiveNumber(length),
    tankShape,
    widthCm: toPositiveNumber(width),
  });
  const loadValue = toPositiveNumber(load);
  const engineKva = toPositiveNumber(engine);
  const cos = toPositiveNumber(cosPhi);
  const consumption =
    loadValue && engineKva && cos && cos <= 1
      ? calculateOperationalConsumptionLiterPerHour({
          cosPhi: cos,
          dieselEngineCapacityKva: engineKva,
          loadUnit,
          loadValue,
        })
      : null;

  // Setelah ditolak server, pindah ke kolom pertama yang salah.
  useEffect(() => {
    if (result.status === "error") {
      formRef.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus();
    }
  }, [result]);

  if (result.status === "success") {
    return (
      <SentNotice
        onRestart={onRestart}
        requesterEmail={requesterEmail}
        result={result}
      />
    );
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // Dikirim lewat onSubmit, bukan action, karena React mengosongkan isian
    // formulir setelah action selesai, juga saat server menolaknya.
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => submit(formData));
  }

  return (
    <form className="grid min-w-0 gap-5" onSubmit={handleSubmit} ref={formRef}>
      <Step
        description="Tempat tangkinya berada. Kode STO dan kode alat dibuat otomatis."
        number={1}
        title="Lokasi"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            error={errors.get("siteName")}
            label="Nama STO"
            name="siteName"
            placeholder="STO Bangil"
            required
          />
          <TextField
            error={errors.get("areaLabel")}
            label="Area atau kota"
            name="areaLabel"
            placeholder="Pasuruan"
            required
          />
          <Field error={errors.get("regionalLabel")} label="Regional Telkom">
            {({ describedBy, id }) => (
              <SelectField
                aria-describedby={describedBy}
                className={getFieldClass(errors.get("regionalLabel"))}
                defaultValue=""
                id={id}
                name="regionalLabel"
                required
              >
                <option disabled value="">
                  Pilih regional
                </option>
                {FTM_REGIONAL_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </SelectField>
            )}
          </Field>
          <Field error={errors.get("wilayahLabel")} label="Wilayah TIF">
            {({ describedBy, id }) => (
              <SelectField
                aria-describedby={describedBy}
                className={getFieldClass(errors.get("wilayahLabel"))}
                defaultValue=""
                id={id}
                name="wilayahLabel"
                required
              >
                <option disabled value="">
                  Pilih wilayah
                </option>
                {FTM_WILAYAH_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </SelectField>
            )}
          </Field>
          <NumberField
            error={errors.get("latitude")}
            hint="Boleh dikosongkan. Dipakai untuk tautan peta."
            label="Latitude"
            max="90"
            min="-90"
            name="latitude"
            placeholder="-7.7201234"
            step="0.0000001"
          />
          <NumberField
            error={errors.get("longitude")}
            hint="Boleh dikosongkan. Salin dari Google Maps."
            label="Longitude"
            max="180"
            min="-180"
            name="longitude"
            placeholder="112.8801234"
            step="0.0000001"
          />
        </div>
      </Step>

      <Step
        description="Ukur bagian dalam tangki dalam sentimeter. Gambarnya ikut berubah."
        number={2}
        title="Tangki dan sensor"
      >
        <TankShapeChoice onChange={setTankShape} value={tankShape} />
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="grid grid-cols-2 content-start gap-4">
            <NumberField
              error={errors.get("lengthCm")}
              label="Panjang"
              name="lengthCm"
              onValueChange={setLength}
              placeholder="150"
              required
              unit="cm"
              value={length}
            />
            {isBox ? (
              <>
                <NumberField
                  error={errors.get("widthCm")}
                  label="Lebar"
                  name="widthCm"
                  onValueChange={setWidth}
                  placeholder="80"
                  required
                  unit="cm"
                  value={width}
                />
                <NumberField
                  error={errors.get("heightCm")}
                  label="Tinggi"
                  name="heightCm"
                  onValueChange={setHeight}
                  placeholder="100"
                  required
                  unit="cm"
                  value={height}
                />
              </>
            ) : (
              <NumberField
                error={errors.get("diameterCm")}
                label="Diameter"
                name="diameterCm"
                onValueChange={setDiameter}
                placeholder="150"
                required
                unit="cm"
                value={diameter}
              />
            )}
            <NumberField
              aria-describedby="sensor-reference-note"
              error={errors.get("sensorMountHeightCm")}
              invalidMessage={
                referenceCheck?.status === "invalid"
                  ? referenceCheck.message
                  : ""
              }
              label="Sensor ke garis penuh"
              min={String(MIN_SENSOR_REFERENCE_CM)}
              name="sensorMountHeightCm"
              onValueChange={setReference}
              placeholder="10"
              required
              unit="cm"
              value={reference}
            />
          </div>
          <div className="flex min-w-0 flex-col items-center justify-center gap-3 rounded-lg bg-zinc-50 p-4 ring-1 ring-zinc-200">
            <SensorReferenceFigure
              referenceLabel={
                reference
                  ? `isi jarak ini: ${reference.replace(".", ",")} cm`
                  : "isi jarak ini"
              }
              tankHeightLabel={
                tankHeight ? `${formatNumber(tankHeight, 2)} cm` : ""
              }
              tankShape={tankShape}
            />
            <p
              aria-live="polite"
              className={`text-sm leading-6 ${
                referenceCheck?.status === "invalid"
                  ? "font-medium text-red-700"
                  : referenceCheck?.status === "review"
                    ? "font-medium text-amber-800"
                    : "text-zinc-600"
              }`}
              id="sensor-reference-note"
            >
              {referenceCheck && referenceCheck.status !== "ok"
                ? referenceCheck.message
                : "Ukur dari sensor ke permukaan solar saat tangki penuh, bukan sampai dasar tangki."}
            </p>
          </div>
        </div>
        {/* Baru sensor solar yang punya program; jenis lain belum bisa diajukan. */}
        <input name="deviceSensorType" type="hidden" value="fuel" />
        {profiles.length > 1 ? (
          <Field
            hint="Papan, sensor, dan kaki yang dipakai alatnya."
            label="Rangkaian alat"
          >
            {({ describedBy, id }) => (
              <SelectField
                aria-describedby={describedBy}
                className={getFieldClass(undefined)}
                id={id}
                key={tankShape}
                name="hardwareProfileId"
                required
              >
                {profiles.map((profile) => (
                  <option key={profile.id} value={profile.id}>
                    {profile.name} ({profile.triggerPin}/{profile.echoPin})
                  </option>
                ))}
              </SelectField>
            )}
          </Field>
        ) : profiles[0] ? (
          <p className="text-sm leading-6 text-zinc-600">
            Rangkaian alat:{" "}
            <span className="font-medium text-zinc-900">
              {profiles[0].name} ({profiles[0].triggerPin}/{profiles[0].echoPin}
              )
            </span>
            <input
              name="hardwareProfileId"
              type="hidden"
              value={profiles[0].id}
            />
          </p>
        ) : (
          <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
            Belum ada rangkaian alat yang aktif untuk bentuk tangki ini. Minta
            admin mengaktifkannya dulu.
          </p>
        )}
      </Step>

      <Step
        description="Dipakai untuk memperkirakan berapa jam genset bisa menyala."
        number={3}
        title="Beban genset"
      >
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <NumberField
            error={errors.get("loadValue")}
            label="Beban lokasi"
            name="loadValue"
            onValueChange={setLoad}
            placeholder="20"
            required
            value={load}
          />
          <Field label="Satuan beban">
            {({ id }) => (
              <SelectField
                className={getFieldClass(undefined)}
                id={id}
                name="loadUnit"
                onChange={(event) =>
                  setLoadUnit(event.target.value as LoadPowerUnit)
                }
                value={loadUnit}
              >
                {Object.entries(LOAD_UNIT_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </SelectField>
            )}
          </Field>
          <NumberField
            error={errors.get("dieselEngineCapacityKva")}
            label="Kapasitas genset"
            name="dieselEngineCapacityKva"
            onValueChange={setEngine}
            placeholder="40"
            required
            unit="kVA"
            value={engine}
          />
          <NumberField
            error={errors.get("cosPhi")}
            hint="Umumnya 0,8."
            label="Cos phi"
            max="1"
            min="0.01"
            name="cosPhi"
            onValueChange={setCosPhi}
            required
            value={cosPhi}
          />
        </div>
      </Step>

      {result.status === "error" ? (
        <div
          className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm leading-6 text-red-900"
          role="alert"
        >
          <p className="font-semibold">{result.message}</p>
          {result.issues && result.issues.length > 0 ? (
            <ul className="mt-1 list-disc pl-5">
              {result.issues.map((issue) => (
                <li key={`${issue.field}-${issue.message}`}>{issue.message}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <BrandPanel>
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <dl className="grid flex-1 gap-x-8 gap-y-4 sm:grid-cols-3">
            <Metric label="Kapasitas tangki" unit="liter" value={capacity} />
            <Metric
              label="Pemakaian genset"
              unit="liter/jam"
              value={consumption}
            />
            <Metric
              label="Bila penuh, cukup untuk"
              unit="jam"
              value={capacity && consumption ? capacity / consumption : null}
            />
          </dl>
          <button
            className={`${LIGHT_BUTTON_CLASS} shrink-0`}
            disabled={isPending || profiles.length === 0}
            type="submit"
          >
            {isPending ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin motion-reduce:animate-none"
              />
            ) : (
              <Send aria-hidden="true" className="size-4" />
            )}
            {isPending ? "Mengirim..." : "Kirim pengajuan"}
          </button>
        </div>
      </BrandPanel>
    </form>
  );
}

// Kunci yang baru membuat formulir kosong lagi untuk perangkat berikutnya.
export function DeviceRequestForm(props: {
  hardwareProfiles: MonitoringHardwareProfile[];
  requesterEmail: string;
}) {
  const [formNumber, setFormNumber] = useState(0);

  return (
    <RequestFields
      {...props}
      key={formNumber}
      onRestart={() => setFormNumber((current) => current + 1)}
    />
  );
}
