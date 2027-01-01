"use client";

import { type AdminTarget } from "@/lib/admin-target";
import { Input } from "@zoonk/ui/components/input";
import { Label } from "@zoonk/ui/components/label";
import { RadioGroup, RadioGroupItem, RadioGroupOption } from "@zoonk/ui/components/radio-group";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useId, useState } from "react";

const SEARCH_DELAY_MS = 300;
const MIN_SEARCH_LENGTH = 2;

type TargetSearch = { failed: boolean; query: string; targets: AdminTarget[] };

function getSearchStatus({
  noneNote,
  query,
  search,
}: {
  noneNote: string;
  query: string;
  search: TargetSearch;
}) {
  if (query.length < MIN_SEARCH_LENGTH) {
    return null;
  }

  if (search.query !== query) {
    return "Searching…";
  }

  if (search.failed) {
    return "Search couldn't load. Edit your search to retry.";
  }

  return search.targets.length === 0 ? `Nothing matches "${query}". ${noneNote}`.trim() : null;
}

/** The records one can go into, each a row: its name over the line that tells it from the others. */
export function AdminTargetOptions({
  label,
  onPick,
  target,
  targets,
}: {
  label: string;
  onPick: (target: AdminTarget | null) => void;
  target: AdminTarget | null;
  targets: readonly AdminTarget[];
}) {
  return (
    <RadioGroup
      aria-label={label}
      className="gap-0 empty:hidden"
      onValueChange={(id) => onPick(targets.find((option) => option.id === id) ?? null)}
      value={target?.id ?? ""}
    >
      {targets.map((option) => (
        <RadioGroupOption
          className="flex items-start gap-3 border-b py-3 font-normal last:border-b-0"
          key={option.id}
        >
          {/* A row is a table's two-line row: a 20 px line and a 16 px one, the radio on the first. */}
          <RadioGroupItem className="mt-0.5" value={option.id} />
          <span className="flex min-w-0 flex-col">
            <span className="leading-5 wrap-break-word">{option.name}</span>
            <span className="text-muted-foreground text-xs leading-4">{option.note}</span>
          </span>
        </RadioGroupOption>
      ))}
    </RadioGroup>
  );
}

/** Picks the record another one goes into by its name, never by an id. */
export function AdminTargetPicker({
  label,
  noneNote = "",
  onPick,
  placeholder,
  recordId,
  search: searchTargets,
  target,
}: {
  label: string;
  /** Why a record staff expect may be missing from an empty search. */
  noneNote?: string;
  onPick: (target: AdminTarget | null) => void;
  placeholder: string;
  recordId: string;
  search: (input: { query: string; recordId: string }) => Promise<AdminTarget[]>;
  target: AdminTarget | null;
}) {
  const inputId = useId();
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState<TargetSearch>({ failed: false, query: "", targets: [] });
  const query = typed.trim();

  useEffect(() => {
    if (query.length < MIN_SEARCH_LENGTH) {
      return;
    }

    let isCurrent = true;

    const timeout = globalThis.setTimeout(async () => {
      const { data, error } = await safeAsync(() => searchTargets({ query, recordId }));

      if (isCurrent) {
        setSearch({ failed: Boolean(error), query, targets: data ?? [] });
      }
    }, SEARCH_DELAY_MS);

    return () => {
      isCurrent = false;
      globalThis.clearTimeout(timeout);
    };
  }, [query, recordId, searchTargets]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <Label htmlFor={inputId}>{label}</Label>
        <Input
          autoComplete="off"
          id={inputId}
          maxLength={100}
          onChange={(event) => {
            setTyped(event.target.value);
            onPick(null);
          }}
          placeholder={placeholder}
          type="search"
          value={typed}
        />
      </div>

      <AdminTargetOptions
        label="Matches"
        onPick={onPick}
        target={target}
        targets={search.query === query ? search.targets : []}
      />

      <p aria-live="polite" className="text-muted-foreground text-xs empty:hidden">
        {getSearchStatus({ noneNote, query, search })}
      </p>
    </div>
  );
}
