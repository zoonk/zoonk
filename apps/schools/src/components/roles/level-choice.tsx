"use client";

import { type SchoolAction, type SchoolArea } from "@zoonk/core/schools/access/areas";
import { cn } from "@zoonk/ui/lib/utils";
import { DownloadIcon, EyeIcon, type LucideIcon, MinusIcon, PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { isTakenOut } from "./taken-out";

export type Level = SchoolAction | "none";

const ICONS: Record<Level, LucideIcon> = { change: PencilIcon, none: MinusIcon, see: EyeIcon };
const ORDER: readonly Level[] = ["none", "see", "change"];
export const LEVEL_RANK: Record<Level, number> = { change: 2, none: 0, see: 1 };

/**
 * Nothing, see or change, for one part of the records. What this reader couldn't give isn't there, unless
 * the role has it already.
 */
export function LevelChoice({
  area,
  label,
  most,
  onChange,
  saved,
  value,
}: {
  area: SchoolArea;
  label: string;
  most: Level;
  onChange: (level: Level) => void;
  saved: Level;
  value: Level;
}) {
  const t = useExtracted();
  const name = useId();
  const highest = Math.max(LEVEL_RANK[most], LEVEL_RANK[saved]);

  const words: Record<Level, string> = {
    change: isTakenOut(area)
      ? t("Download")
      : t({
          description: "What a role may do with part of a school's records.",
          message: "Change",
        }),
    none: t({ description: "A role doesn't see part of a school's records.", message: "Nothing" }),
    see: t({ description: "What a role may do with part of a school's records.", message: "See" }),
  };

  return (
    <fieldset className="-me-1 flex shrink-0 gap-1">
      <legend className="sr-only">{label}</legend>
      {ORDER.map((level) => {
        const Icon = level === "change" && isTakenOut(area) ? DownloadIcon : ICONS[level];

        // Its room stays, so each column of the page is one level from top to bottom.
        if (LEVEL_RANK[level] > highest) {
          return <span aria-hidden="true" className="size-11" key={level} />;
        }

        return (
          <label
            className={cn(
              "text-muted-foreground/70 has-focus-visible:ring-ring/50 relative isolate flex size-11 cursor-pointer items-center justify-center rounded-lg has-focus-visible:ring-[3px]",
              "has-checked:text-foreground has-checked:before:bg-muted hover:text-foreground before:absolute before:inset-1 before:-z-10 before:rounded-md",
            )}
            key={level}
            title={words[level]}
          >
            <input
              checked={value === level}
              className="absolute inset-0 cursor-pointer opacity-0"
              name={name}
              onChange={() => onChange(level)}
              type="radio"
              value={level}
            />
            <Icon aria-hidden="true" className="size-4" />
            <span className="sr-only">{words[level]}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
