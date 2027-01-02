"use client";

import { RadioGroup, RadioGroupItem } from "@zoonk/ui/components/radio-group";
import { useExtracted } from "next-intl";
import { useId } from "react";

function useColors() {
  const t = useExtracted();

  return [
    { label: t("Blue"), value: "#1d4ed8" },
    { label: t("Light blue"), value: "#0e7fb8" },
    { label: t("Green"), value: "#1a6b4f" },
    {
      label: t({ description: "[color] A color of a school.", message: "Yellow" }),
      value: "#e0a100",
    },
    { label: t("Orange"), value: "#c2570c" },
    { label: t({ description: "[color] A color of a school.", message: "Red" }), value: "#b4232a" },
    { label: t("Pink"), value: "#b8326f" },
    {
      label: t({ description: "[color] A color of a school.", message: "Purple" }),
      value: "#6d3fc0",
    },
    {
      label: t({ description: "[color] A color of a school.", message: "Gray" }),
      value: "#475569",
    },
  ];
}

export function ColorField({
  onChange,
  saved,
  value,
}: {
  onChange: (color: string) => void;
  /** The school's color, which may be one of its own. */
  saved: string | null;
  value: string | null;
}) {
  const t = useExtracted();
  const labelId = useId();
  const ours = useColors();
  const isOwn = saved !== null && ours.every((color) => color.value !== saved);
  const colors = isOwn ? [{ label: t("Your color"), value: saved }, ...ours] : ours;

  return (
    <div className="flex flex-col gap-3">
      <span className="text-sm font-medium" id={labelId}>
        {t("Color")}
      </span>
      <RadioGroup
        aria-labelledby={labelId}
        className="flex flex-wrap gap-3"
        onValueChange={(picked) => onChange(String(picked))}
        value={value ?? ""}
      >
        {colors.map((color) => (
          <RadioGroupItem
            aria-label={color.label}
            className="aria-checked:ring-foreground ring-offset-background size-9 border-transparent ring-offset-2 aria-checked:border-transparent aria-checked:ring-2 *:data-[slot=radio-group-indicator]:hidden"
            key={color.value}
            style={{ backgroundColor: color.value }}
            value={color.value}
          />
        ))}
      </RadioGroup>
    </div>
  );
}
