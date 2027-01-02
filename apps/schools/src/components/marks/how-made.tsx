"use client";

import { type Cell } from "@zoonk/core/schools/marks/cell";
import { type Scale } from "@zoonk/core/schools/places/place-schema";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { ResultText, useMarkText } from "./mark-text";

export type ResultPart = {
  /** What a teacher may do about it, such as saying it doesn't count. */
  action?: React.ReactNode;
  cell: Cell;
  key: string;
  /** What it's on, which for a habit of work isn't the result's own. */
  scale: Scale | null;
  title: string;
  /** 0 for a skill or a habit, whose level is its own. */
  weight: number;
};

/**
 * Everything a result is made of: each mark, how much it counts when they don't all count the same, and
 * what they add up to. A teacher, a student and a family see the same one.
 */
export function HowMade({
  parts,
  scale,
  value,
}: {
  parts: readonly ResultPart[];
  /** What they add up to is on. */
  scale: Scale | null;
  value: number | null;
}) {
  const t = useExtracted();
  const toText = useMarkText();
  const format = useFormatNumber();
  const counted = parts.filter(({ weight }) => weight > 0);
  const isEven = new Set(counted.map(({ weight }) => weight)).size <= 1;

  return (
    <ListGroup>
      {parts.map(({ action, cell, key, scale: own, title, weight }) => (
        <ListRow className="items-center" key={key}>
          <ListRowContent>
            <ListRowTitle className="font-normal">{title}</ListRowTitle>
          </ListRowContent>
          <ListRowTrailing className="gap-3">
            {cell.state === "missing" || cell.state === "toCheck" ? action : null}
            {!isEven && weight > 0 && (
              <span className="text-muted-foreground">
                {t({
                  description:
                    "How many times one mark counts in the average. {weight} is a number, such as ×2.",
                  message: "×{weight}",
                  values: { weight: format(weight) },
                })}
              </span>
            )}
            {cell.from && (
              <span className="text-muted-foreground">
                {t("{points} of {all}", {
                  all: format(cell.from.outOf),
                  points: format(cell.from.points),
                })}
              </span>
            )}
            {cell.state === "excused" ? (
              <span className="font-sans">
                {t({ description: "A mark this student doesn't owe.", message: "Doesn’t count" })}
              </span>
            ) : (
              <span className={cn("text-foreground", own?.kind === "levels" && "font-sans")}>
                {toText(own, cell.value) || "–"}
              </span>
            )}
          </ListRowTrailing>
        </ListRow>
      ))}
      {counted.length > 0 || parts.length === 0 ? (
        <ListRow className="items-center">
          <ListRowContent>
            <ListRowTitle>
              {t({ description: "What a list of marks adds up to.", message: "Average" })}
            </ListRowTitle>
          </ListRowContent>
          <ListRowTrailing className="text-foreground text-base">
            <ResultText isInColumn={false} scale={scale} value={value} />
          </ListRowTrailing>
        </ListRow>
      ) : null}
    </ListGroup>
  );
}
