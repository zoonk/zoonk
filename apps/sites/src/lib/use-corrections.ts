"use client";

import {
  type CompanyCorrections,
  companyCorrectionsSchema,
} from "@zoonk/core/brands/pages/corrections-contract";
import { type FoundCompany } from "@zoonk/core/brands/pages/get-found-company";
import { deviceStorage, subscribeToDeviceStorage } from "@zoonk/learn/_utils/device-storage";
import { parseJsonOrNull } from "@zoonk/utils/json";
import { useMemo, useSyncExternalStore } from "react";

/** Each company's site is its own origin, so one key never holds another company's. */
const STORAGE_KEY = "company-corrections";
const NONE: CompanyCorrections = { added: [], removed: [] };

const listeners = new Set<() => void>();
/** Holds them while the page is open where the browser keeps nothing, such as in a private window. */
let unsaved: string | null = null;

function read(): string | null {
  return deviceStorage.get(STORAGE_KEY) ?? unsaved;
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  const unsubscribe = subscribeToDeviceStorage(onChange);

  return () => {
    listeners.delete(onChange);
    unsubscribe();
  };
}

function parse(stored: string | null): CompanyCorrections {
  const { data } = companyCorrectionsSchema.safeParse(parseJsonOrNull(stored ?? ""));
  return data ?? NONE;
}

/** What this browser's person fixed, to send with their claim. */
export function readCorrections(): CompanyCorrections {
  return parse(read());
}

/** Once it's saved with the company, or the company went to someone else. */
export function forgetCorrections(): void {
  unsaved = null;
  deviceStorage.remove(STORAGE_KEY);
}

function save(corrections: CompanyCorrections): void {
  unsaved = JSON.stringify(corrections);
  deviceStorage.set(STORAGE_KEY, unsaved);

  for (const listener of listeners) {
    listener();
  }
}

/**
 * The company as whoever typed its website fixed it. Nobody has shown it's theirs yet, so what they
 * fix stays in their browser, where they find it again, until they do.
 */
export function useCorrectedCompany(found: FoundCompany) {
  const stored = useSyncExternalStore(subscribe, read, () => null);

  const corrections = useMemo(() => parse(stored), [stored]);
  const { added, removed } = corrections;

  return {
    add: (name: string) => save({ ...corrections, added: [...added, name] }),
    line: corrections.line ?? found.description,
    name: corrections.name ?? found.name,
    products: [
      ...found.products.filter((product) => !removed.includes(product.id)),
      ...added.map((name) => ({ id: name, name })),
    ],
    remove: (id: string) =>
      save(
        added.includes(id)
          ? { ...corrections, added: added.filter((name) => name !== id) }
          : { ...corrections, removed: [...removed, id] },
      ),
    rename: ({ line, name }: { line: string; name: string }) =>
      save({ ...corrections, line: line || undefined, name }),
  };
}
