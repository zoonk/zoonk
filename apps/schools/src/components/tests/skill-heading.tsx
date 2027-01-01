"use client";

import { type SkillCode } from "@zoonk/core/schools/library/skill-codes";
import { type groupBySkill } from "@zoonk/core/schools/tests/by-skill";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { SkillCodes } from "../library/skill-codes";

type SkillPoints = {
  /** What it's called officially, for its teacher. */
  codes?: readonly Pick<SkillCode, "code">[];
  outOf: number;
  points: number;
  skill: ReturnType<typeof groupBySkill>[number]["skill"];
};

/** What a student got of one skill a test asked, in one line. */
export function SkillLine({
  className,
  codes,
  outOf,
  points,
  skill,
}: SkillPoints & { className?: string }) {
  const t = useExtracted();
  const format = useFormatNumber();

  return (
    <span className={cn("flex items-baseline justify-between gap-4", className)}>
      <span className="min-w-0 wrap-anywhere">
        {codes && <SkillCodes className="me-2" codes={codes} />}
        {skill ? (
          <ItemLine text={skill.name} />
        ) : (
          t({
            description: "Over a test's questions that don't belong to any skill.",
            message: "Other questions",
          })
        )}
      </span>
      <span className="text-muted-foreground shrink-0 font-mono text-sm font-normal tabular-nums">
        <span aria-hidden="true">{`${format(points)}/${format(outOf)}`}</span>
        <span className="sr-only">
          {t("{points} of {all}", { all: format(outOf), points: format(points) })}
        </span>
      </span>
    </span>
  );
}

/** The same over that skill's questions. */
export function SkillHeading({ id, ...line }: SkillPoints & { id?: string }) {
  return (
    <h2 className="text-base leading-snug font-medium" id={id}>
      <SkillLine {...line} />
    </h2>
  );
}
