"use client";

import { FieldError } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect } from "@zoonk/ui/components/native-select";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useId } from "react";

/** What's typed comes first: the pay goes on in its amount, not in its currency. */
function focusField(row: HTMLFieldSetElement | null) {
  const field = row?.querySelector("input") ?? row?.querySelector("select");
  field?.focus();
}

/** A fact as it reads, which a press turns into its field. */
export function FactRow({
  add,
  children,
  isOpen,
  name,
  note,
  onOpen,
  value,
}: {
  /** What the row says while it has no value. */
  add: string;
  children: React.ReactNode;
  isOpen: boolean;
  name: string;
  note?: React.ReactNode;
  onOpen: () => void;
  value: React.ReactNode;
}) {
  const id = useId();
  // One that's a field from the start leaves the focus where it is.
  const startsOpen = useFirstValue(isOpen);

  return (
    <div className="flex flex-col gap-2">
      {isOpen ? (
        <fieldset
          aria-labelledby={id}
          className="flex flex-col gap-2 py-2 sm:flex-row sm:items-baseline sm:gap-4"
          ref={startsOpen ? undefined : focusField}
        >
          <span className="text-muted-foreground w-40 shrink-0 text-sm" id={id}>
            {name}
          </span>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{children}</div>
        </fieldset>
      ) : (
        <button
          className="focus-visible:ring-ring/50 flex min-h-11 items-center gap-4 rounded-md text-left text-sm outline-none focus-visible:ring-[3px] pointer-fine:min-h-10"
          onClick={onOpen}
          type="button"
        >
          <span className="text-muted-foreground w-32 shrink-0 sm:w-40">{name}</span>
          <span className={cn("min-w-0 flex-1 truncate", !value && "text-faint")}>
            {value || add}
          </span>
        </button>
      )}
      {note}
    </div>
  );
}

type RowProps = Omit<React.ComponentProps<typeof FactRow>, "children" | "value">;

export function TextFactRow({
  field,
  name,
  onChange,
  problem,
  shown,
  value,
  ...row
}: RowProps & {
  /** What its field takes, beside its words. */
  field?: Omit<React.ComponentProps<typeof Input>, "onChange" | "value">;
  onChange: (value: string) => void;
  /** What's wrong with what's typed. */
  problem?: string | false;
  /** Its words at rest, when they aren't read as they're typed. */
  shown?: string;
  value: string;
}) {
  const problemId = useId();

  return (
    <FactRow name={name} value={shown ?? value} {...row}>
      <Input
        aria-describedby={problem ? problemId : undefined}
        aria-invalid={problem ? true : undefined}
        aria-label={name}
        className="flex-1"
        onChange={(event) => onChange(event.target.value)}
        value={value}
        {...field}
      />
      {problem && (
        <FieldError className="basis-full" id={problemId}>
          {problem}
        </FieldError>
      )}
    </FactRow>
  );
}

/** `names` has every choice under what the job stores for it. */
export function ChoiceFactRow<Value extends string>({
  name,
  names,
  onPick,
  value,
  ...row
}: RowProps & {
  names: Readonly<Record<Value, string>>;
  onPick: (value: Value | null) => void;
  value: Value | null;
}) {
  const t = useExtracted();

  const isValue = (picked: string): picked is Value => Object.hasOwn(names, picked);

  return (
    <FactRow name={name} value={value && names[value]} {...row}>
      <NativeSelect
        aria-label={name}
        onChange={({ target }) => onPick(isValue(target.value) ? target.value : null)}
        value={value ?? ""}
      >
        <option value="">
          {t({
            description: "In a list of choices, when a company doesn't say.",
            message: "Not said",
          })}
        </option>
        {Object.entries<string>(names).map(([option, words]) => (
          <option key={option} value={option}>
            {words}
          </option>
        ))}
      </NativeSelect>
    </FactRow>
  );
}
