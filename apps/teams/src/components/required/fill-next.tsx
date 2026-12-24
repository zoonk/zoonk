"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PartSheet } from "./part-sheet";
import { type Part, type PartRow } from "./part-words";

/** Opens the first thing a law's course still needs from the company, and then the next. */
export function FillNext({
  company,
  part,
  rows,
  trainingId,
}: {
  company: string;
  part: Part;
  rows: readonly PartRow[];
  trainingId: string;
}) {
  const t = useExtracted();
  const [editing, setEditing] = useState<PartRow | null>(null);
  const next = rows.find((row) => row.isMissing);
  const hasBegun = rows.some((row) => row.said !== null);

  return (
    next && (
      <>
        <EnterButton onClick={() => setEditing(next)}>
          {hasBegun
            ? t("Continue")
            : t({
                description:
                  "[start-button] A button. Opens the first of the things a company fills in before it can give a course.",
                message: "Start",
              })}
        </EnterButton>
        {editing && (
          <PartSheet
            company={company}
            onClose={() => setEditing(null)}
            part={part}
            row={editing}
            trainingId={trainingId}
          />
        )}
      </>
    )
  );
}
