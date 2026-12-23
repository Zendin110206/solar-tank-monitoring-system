import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Card } from "./card";
import { ActionMessage } from "./message";
import { SelectField } from "./select-field";

// Setiap komponen harus menghasilkan HTML yang sama persis dengan markup yang dulu
// ditulis langsung di halaman, supaya tampilannya tidak berubah.
const html = renderToStaticMarkup;

describe("kit UI", () => {
  it("Card sama dengan <section> kartu standar", () => {
    expect(html(<Card>isi</Card>)).toBe(
      html(
        <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
          isi
        </section>,
      ),
    );
  });

  it("Card meneruskan elemen, kelas tambahan di depan, dan atribut lain", () => {
    expect(
      html(
        <Card as="article" className="animate-soft-fade min-w-0" id="ringkasan">
          isi
        </Card>,
      ),
    ).toBe(
      html(
        <article
          className="animate-soft-fade min-w-0 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm"
          id="ringkasan"
        >
          isi
        </article>,
      ),
    );
  });

  it("ActionMessage sama dengan pesan hasil aksi lama", () => {
    expect(html(<ActionMessage tone="danger">Gagal.</ActionMessage>)).toBe(
      html(
        <p className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm font-semibold leading-6 text-red-700">
          Gagal.
        </p>,
      ),
    );
    expect(html(<ActionMessage tone="success">Berhasil.</ActionMessage>)).toBe(
      html(
        <p className="rounded-lg border border-emerald-100 bg-emerald-50 px-3 py-2 text-sm font-semibold leading-6 text-emerald-700">
          Berhasil.
        </p>,
      ),
    );
  });

  it("SelectField menyembunyikan panah bawaan dan memasang satu ikon panah di kanan", () => {
    const markup = html(
      <SelectField
        className="h-11 border"
        defaultValue=""
        id="peran"
        name="peran"
      >
        <option value="">Pilih</option>
      </SelectField>,
    );

    expect(markup).toContain(
      'class="h-11 border cursor-pointer appearance-none !pr-11',
    );
    expect(markup).toContain('id="peran"');
    expect(markup.match(/<svg/g)).toHaveLength(1);
    expect(markup).toMatch(
      /<\/select><svg[^>]*class="[^"]*pointer-events-none absolute right-4 top-1\/2/,
    );
  });
});
