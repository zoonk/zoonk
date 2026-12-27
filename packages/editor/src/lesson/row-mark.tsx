"use client";

import { CHOICE_MARK_LINE_CLASS } from "@zoonk/learn/_components/answer-pick-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type Edit } from "./content-paths";
import { type Row } from "./layout";

const MARK_CLASS = cn(
  CHOICE_MARK_LINE_CLASS,
  "grid size-4 shrink-0 place-items-center rounded-full border",
);

/** Which answer is right, or which step holds the mistake: a press marks another one. */
export function RowMark({
  canEdit,
  isMany,
  mark: { isOn, of, toggle },
  name,
  onEdit,
}: {
  canEdit: boolean;
  isMany: boolean;
  mark: NonNullable<Row["mark"]>;
  name: string;
  onEdit: (edit: Edit) => void;
}) {
  const t = useExtracted();
  const label = of === "right" ? t("Right answer") : t("The step with the mistake");
  const Icon = of === "right" ? CheckIcon : XIcon;

  const look = cn(
    MARK_CLASS,
    isOn && (of === "right" ? "bg-success text-background" : "bg-destructive text-background"),
    isOn && "border-transparent",
  );

  const glyph = isOn && <Icon aria-hidden="true" className="size-3" strokeWidth={3} />;

  if (!canEdit) {
    return (
      <span
        aria-label={isOn ? label : undefined}
        className={cn(look, "mt-1")}
        role={isOn ? "img" : undefined}
      >
        {glyph}
      </span>
    );
  }

  return (
    <button
      aria-checked={isOn}
      aria-label={name ? `${label}: ${name}` : label}
      // The line beside it is pressed from 2px after the circle, so its 44px reach the other way.
      className="group/mark -ms-6.5 -me-0.5 -mt-2.5 -mb-3.5 flex size-11 shrink-0 items-center justify-end pe-0.5 outline-none"
      onClick={() => onEdit(toggle)}
      role={isMany ? "checkbox" : "radio"}
      type="button"
    >
      <span
        className={cn(
          look,
          "group-focus-visible/mark:ring-ring/50 group-focus-visible/mark:ring-[3px]",
        )}
      >
        {glyph}
      </span>
    </button>
  );
}

export function useTrueOrFalse(): (isTrue: boolean) => string {
  const t = useExtracted();

  return (isTrue) =>
    isTrue
      ? t({ description: "An answer to a true or false question.", message: "True" })
      : t({ description: "An answer to a true or false question.", message: "False" });
}
