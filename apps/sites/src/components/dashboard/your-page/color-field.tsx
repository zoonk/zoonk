"use client";

import { RadioInput } from "@zoonk/ui/components/radio-input";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useId } from "react";

const SWATCH_CLASS =
  "press relative size-8 rounded-full ring-offset-2 ring-offset-background has-checked:ring-2 has-checked:ring-foreground has-focus-visible:outline-ring has-focus-visible:outline-3 has-focus-visible:outline-offset-4";

const WHEEL =
  "conic-gradient(from 90deg, #dc2626, #ca8a04, #16a34a, #0891b2, #4f46e5, #c026d3, #dc2626)";

/** What the company's initials sit on while it has no logo. */
export function ColorField({
  onChange,
  value,
}: {
  onChange: (color: string | null) => void;
  /** `#rrggbb`; null is the page's own ink. */
  value: string | null;
}) {
  const t = useExtracted();
  const name = useId();

  const colors = [
    { color: null, label: t({ description: "A color.", message: "Black" }) },
    { color: "#0b57d0", label: t({ description: "A color.", message: "Blue" }) },
    { color: "#0f766e", label: t({ description: "A color.", message: "Green" }) },
    { color: "#b45309", label: t({ description: "A color.", message: "Orange" }) },
    { color: "#be185d", label: t({ description: "A color.", message: "Pink" }) },
  ];

  const isOwn = !colors.some((entry) => entry.color === value);

  return (
    <fieldset className="flex flex-col gap-2.5">
      <legend className="mb-2.5 text-sm font-medium">{t("Color")}</legend>
      <div className="flex gap-3">
        {colors.map(({ color, label }) => (
          <span
            className={cn(SWATCH_CLASS, !color && "bg-foreground")}
            key={label}
            style={color ? { backgroundColor: color } : undefined}
          >
            <RadioInput
              aria-label={label}
              checked={color === value}
              className="absolute -inset-1.5 size-11 cursor-pointer opacity-0"
              name={name}
              onChange={() => onChange(color)}
            />
          </span>
        ))}
        <span
          className={cn(SWATCH_CLASS, isOwn && "ring-foreground ring-2")}
          style={isOwn && value ? { backgroundColor: value } : { backgroundImage: WHEEL }}
        >
          <input
            aria-label={t("Another color")}
            className="absolute -inset-1.5 size-11 cursor-pointer opacity-0"
            onChange={(event) => onChange(event.target.value)}
            type="color"
            value={value ?? "#000000"}
          />
        </span>
      </div>
    </fieldset>
  );
}
