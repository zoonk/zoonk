"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { ChoiceRows } from "@zoonk/learn/_components/choice-rows";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type GradingGroup, type GradingScale } from "./grading-view";
import {
  FEWEST_LEVELS,
  type LevelDraft,
  LevelFields,
  toLevelDraft,
  toLevelScale,
} from "./level-fields";
import {
  NumberFields,
  STARTING_NUMBERS,
  isNumber,
  toNumberDraft,
  toNumberScale,
} from "./number-fields";
import { useGradingChange } from "./use-grading-change";

type Kind = GradingScale["kind"];

/** How a group of grades is marked: numbers, words, or comments alone. */
export function ScaleSheet({
  group,
  onClose,
  title,
  yearId,
}: {
  group: GradingGroup;
  onClose: () => void;
  title: string;
  yearId: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { scale } = group;

  const { asking, pending, submit } = useGradingChange({
    grades: group.grades,
    onDone: onClose,
    yearId,
  });

  const [kind, setKind] = useState<Kind>(scale?.kind ?? "number");

  const [numbers, setNumbers] = useState(() =>
    scale?.kind === "number" ? toNumberDraft(scale) : STARTING_NUMBERS,
  );

  const [levels, setLevels] = useState<LevelDraft>(() =>
    scale?.kind === "levels"
      ? toLevelDraft({ locale, scale })
      : {
          levels: [
            t({
              description: "The lowest of three words a teacher marks with.",
              message: "Not there yet",
            }),
            t({
              description: "The middle of three words a teacher marks with.",
              message: "Nearly there",
            }),
            t({
              description: "The highest of three words a teacher marks with.",
              message: "Can do it",
            }),
          ].map((label, index) => ({ id: `level-${index + 1}`, label, saved: null })),
          pass: "level-2",
        },
  );

  const next = {
    comment: { kind: "comment" as const },
    levels: toLevelScale({ draft: levels, locale }),
    number: toNumberScale(numbers),
  }[kind];

  const isWhole =
    kind === "number"
      ? isNumber(numbers.min) && isNumber(numbers.max)
      : kind === "comment" ||
        levels.levels.filter(({ label }) => label.trim()).length >= FEWEST_LEVELS;

  // Comments alone can't say who passes, so nobody's year hangs on them.
  const passing = kind === "comment" ? { kind: "always" as const } : undefined;

  return (
    <FormSheet
      busy={pending}
      canSave={isWhole}
      onClose={onClose}
      onSubmit={() => submit({ passing, scale: next })}
      title={title}
    >
      <ChoiceRows
        choices={[
          { label: t("Numbers"), value: "number" },
          {
            label: t({
              description: "Marks given as words or letters instead of numbers.",
              message: "Words or letters",
            }),
            value: "levels",
          },
          {
            label: t({
              description: "Marks given only as what the teacher writes.",
              message: "Only comments",
            }),
            value: "comment",
          },
        ]}
        label={title}
        onChange={setKind}
        value={kind}
      />
      {kind === "number" && <NumberFields draft={numbers} onChange={setNumbers} />}
      {kind === "levels" && <LevelFields draft={levels} onChange={setLevels} />}
      {asking}
    </FormSheet>
  );
}
