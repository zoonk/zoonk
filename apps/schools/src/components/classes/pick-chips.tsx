"use client";

import { Toggle } from "@zoonk/ui/components/toggle";

type Option = {
  /** Quieter, after the name, such as who has it now. */
  detail?: string;
  key: string;
  name: string;
};

/** One or more of a few short names, such as grades or subjects. */
export function PickChips({
  isTitled = false,
  label,
  onChange,
  options,
  picked,
}: {
  /** The sheet's own title already says it. */
  isTitled?: boolean;
  label: string;
  onChange: (picked: string[]) => void;
  options: readonly Option[];
  picked: readonly string[];
}) {
  return (
    <fieldset className="flex min-w-0 flex-col">
      <legend className={isTitled ? "sr-only" : "mb-3 text-sm font-medium"}>{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(({ detail, key, name }) => (
          <Toggle
            key={key}
            onPressedChange={(pressed) => {
              const next = new Set(
                pressed ? [...picked, key] : picked.filter((one) => one !== key),
              );
              // In the list's own order, whatever order they were pressed in.
              onChange(options.map((option) => option.key).filter((one) => next.has(one)));
            }}
            pressed={picked.includes(key)}
            type="button"
            variant="outline"
          >
            {name}
            {detail && <span className="text-muted-foreground font-normal">{detail}</span>}
          </Toggle>
        ))}
      </div>
    </fieldset>
  );
}
