"use client";

import { Toggle } from "@zoonk/ui/components/toggle";

/** Any of a few things of theirs, each on or off. */
export function Picks({
  label,
  onChange,
  options,
  picked,
}: {
  label: string;
  onChange: (ids: string[]) => void;
  options: readonly { id: string; name: string }[];
  picked: readonly string[];
}) {
  return (
    options.length > 0 && (
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="float-left text-sm leading-snug font-medium">{label}</legend>
        <div className="flex flex-wrap gap-2">
          {options.map(({ id, name }) => (
            <Toggle
              className="h-auto min-h-9 max-w-full py-1.5 text-left whitespace-normal"
              key={id}
              onPressedChange={(isPicked) =>
                onChange(isPicked ? [...picked, id] : picked.filter((one) => one !== id))
              }
              pressed={picked.includes(id)}
              type="button"
              variant="outline"
            >
              {name}
            </Toggle>
          ))}
        </div>
      </fieldset>
    )
  );
}
