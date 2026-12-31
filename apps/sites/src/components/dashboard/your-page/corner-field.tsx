"use client";

import { type CompanyLook } from "@zoonk/core/brands/look/look-contract";
import { RadioInput } from "@zoonk/ui/components/radio-input";
import { useExtracted } from "next-intl";
import { useId } from "react";

type Corner = CompanyLook["corner"];

const SLIGHT = 6;
const ROUND = 12;

/** Each as it's stored, with the curve that draws it. */
const CORNERS = [
  { corner: 0, curve: 0 },
  { corner: SLIGHT, curve: 4 },
  { corner: ROUND, curve: 8 },
  { corner: "pill", curve: 14 },
] as const satisfies { corner: Corner; curve: number }[];

type Choice = (typeof CORNERS)[number]["corner"];

/** One read off a website can be any size between these. */
function findNearest(corner: Corner): Choice {
  if (corner === "pill") {
    return corner;
  }

  const far = (choice: Choice) =>
    choice === "pill" ? Number.POSITIVE_INFINITY : Math.abs(choice - corner);

  return CORNERS.map((entry) => entry.corner).reduce((best, choice) =>
    far(choice) < far(best) ? choice : best,
  );
}

/** Where its two lines run. */
const EDGE = 5;

function CornerLine({ curve }: { curve: number }) {
  const turn = EDGE + curve;

  return (
    <svg
      aria-hidden="true"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeWidth={1.75}
      viewBox="0 0 24 24"
    >
      <path d={`M${EDGE} 20V${turn}A${curve} ${curve} 0 0 1 ${turn} ${EDGE}H20`} />
    </svg>
  );
}

export function CornerField({
  corner,
  onChange,
}: {
  corner: Corner;
  onChange: (corner: Corner) => void;
}) {
  const t = useExtracted();
  const name = useId();
  const nearest = findNearest(corner);

  const labels: Record<Choice, string> = {
    0: t({ description: "The shape of a button's corners.", message: "Square" }),
    [ROUND]: t({ description: "The shape of a button's corners.", message: "Round" }),
    [SLIGHT]: t({ description: "The shape of a button's corners.", message: "Slightly round" }),
    pill: t({
      description: "The shape of a button whose ends are half circles.",
      message: "Fully round",
    }),
  };

  return (
    <fieldset className="grid grid-cols-4 gap-2">
      <legend className="sr-only">{t("Corners")}</legend>
      {CORNERS.map((choice) => (
        <label
          className="press hover:bg-muted/60 has-checked:bg-selected-tint picked:forced-fill has-focus-visible:ring-ring/50 relative flex h-11 cursor-pointer items-center justify-center rounded-lg transition-colors has-focus-visible:ring-[3px]"
          key={choice.corner}
        >
          <CornerLine curve={choice.curve} />
          <span className="sr-only">{labels[choice.corner]}</span>
          <RadioInput
            checked={choice.corner === nearest}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
            name={name}
            onChange={() => onChange(choice.corner)}
          />
        </label>
      ))}
    </fieldset>
  );
}
