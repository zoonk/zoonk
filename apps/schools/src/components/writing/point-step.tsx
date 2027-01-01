"use client";

import { type ToCheck } from "@zoonk/core/schools/work/check-work";
import { type DecidedPoint } from "@zoonk/core/schools/writing/writing-points";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useEffect, useId, useRef } from "react";
import { StepPicker } from "./step-picker";
import { SuggestedByAi } from "./suggested-by-ai";

const MAX_REASON = 300;

/** Why it got that step, which its student reads. It comes into sight when it opens under the steps. */
function Why({
  isSuggested,
  onReason,
  reason,
}: {
  isSuggested: boolean;
  onReason: (reason: string) => void;
  reason: string;
}) {
  const t = useExtracted();
  const id = useId();
  const field = useRef<HTMLDivElement>(null);

  useEffect(() => {
    field.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, []);

  return (
    <Field ref={field}>
      <div className="flex items-center justify-between gap-4">
        <FieldLabel htmlFor={id}>
          {t({
            description: "Over the box where a teacher says why a text got what it got.",
            message: "Why",
          })}
        </FieldLabel>
        {isSuggested && <SuggestedByAi />}
      </div>
      <Textarea
        className="min-h-11 text-sm"
        id={id}
        maxLength={MAX_REASON}
        onChange={(event) => onReason(event.target.value)}
        value={reason}
      />
    </Field>
  );
}

/** One thing to judge: how much of it is there, in four steps, and once one is picked, why. */
export function PointStep({
  isSuggested,
  onGrade,
  onReason,
  point: { level, reason },
  row,
}: {
  /** The reason is still the one AI wrote. */
  isSuggested: boolean;
  onGrade: (level: number) => void;
  onReason: (reason: string) => void;
  point: DecidedPoint;
  row: ToCheck["rubric"][number];
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-semibold text-pretty">{row.criterion}</h2>
      <StepPicker level={level} onPick={onGrade} row={row} />
      {level !== null && <Why isSuggested={isSuggested} onReason={onReason} reason={reason} />}
    </section>
  );
}
