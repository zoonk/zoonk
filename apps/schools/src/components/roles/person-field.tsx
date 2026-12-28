"use client";

import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { FindPerson } from "./find-person";

export type Picked = { id: string; name: string };

function PickedPerson({ onClear, person }: { onClear: () => void; person: Picked }) {
  const t = useExtracted();

  return (
    <div className="bg-muted/60 flex min-h-11 items-center justify-between rounded-lg ps-3">
      <span className="min-w-0 truncate text-sm font-medium">{person.name}</span>
      <Button
        aria-label={t("Pick someone else")}
        onClick={onClear}
        size="icon-lg"
        type="button"
        variant="ghost"
      >
        <XIcon aria-hidden="true" />
      </Button>
    </div>
  );
}

/** Somebody found by their name, or what was typed of it. */
export function PersonField({
  kind,
  label,
  onPick,
  onType,
  person,
  query,
  schoolId,
}: Omit<React.ComponentProps<typeof FindPerson>, "id" | "onPick"> & {
  label: string;
  onPick: (person: Picked | null) => void;
  person: Picked | null;
}) {
  const id = useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {person ? (
        <PickedPerson onClear={() => onPick(null)} person={person} />
      ) : (
        <FindPerson
          id={id}
          kind={kind}
          onPick={onPick}
          onType={onType}
          query={query}
          schoolId={schoolId}
        />
      )}
    </Field>
  );
}
