"use client";

import { Search } from "lucide-react";
import Form from "next/form";

import { FIELD_CLASS } from "@/components/ui/field-class";
import { SelectField } from "@/components/ui/select-field";
import {
  ROLE_OPTIONS,
  SORT_OPTIONS,
  USERS_PATH,
  type UsersPageState,
  VERIFICATION_OPTIONS,
} from "./users-page-state";

const SELECTS = [
  { label: "Peran", name: "role", options: ROLE_OPTIONS },
  {
    label: "Keadaan email",
    name: "verification",
    options: VERIFICATION_OPTIONS,
  },
  { label: "Urutkan", name: "sort", options: SORT_OPTIONS },
] as const;

// Pilihan langsung berlaku saat diganti; pencarian berlaku saat Enter ditekan.
export function UserFilters({ state }: { state: UsersPageState }) {
  return (
    <Form
      action={USERS_PATH}
      className="grid gap-3 sm:grid-cols-3 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]"
      key={JSON.stringify(state)}
      replace
      scroll={false}
    >
      {state.status === "all" ? null : (
        <input name="status" type="hidden" value={state.status} />
      )}
      <label className="relative block sm:col-span-3 lg:col-span-1">
        <span className="sr-only">Cari pengguna</span>
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
        />
        <input
          className={`${FIELD_CLASS} pl-10`}
          defaultValue={state.query}
          enterKeyHint="search"
          name="q"
          placeholder="Cari nama atau email"
          type="search"
        />
      </label>
      {SELECTS.map((select) => (
        <label className="block min-w-0" key={select.name}>
          <span className="sr-only">{select.label}</span>
          <SelectField
            className={FIELD_CLASS}
            defaultValue={state[select.name]}
            name={select.name}
            onChange={(event) => event.currentTarget.form?.requestSubmit()}
          >
            {select.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </SelectField>
        </label>
      ))}
    </Form>
  );
}
