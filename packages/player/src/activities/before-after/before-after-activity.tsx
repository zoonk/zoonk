"use client";

import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { useSpokenText } from "@zoonk/learn/rich-text/use-spoken-text";
import { BusyIcon } from "@zoonk/ui/components/button";
import { ArrowDown, Eye } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef } from "react";
import { z } from "zod";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { useCanvasQuestion } from "../_utils/canvas-question";
import { computeActivityValue } from "../_utils/compute-activity-value";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { BeforeAfterState } from "./before-after-state";

const isRevealedSchema = z.boolean();

type BeforeAfterProps = ActivityRendererProps<"beforeAfter">;
type State = BeforeAfterProps["content"]["fields"]["before"];

function useDescribeState() {
  const format = useFormatNumber();
  const spoken = useSpokenText();

  return (state: State) =>
    [
      `${state.label}:`,
      state.facts
        .map((fact) => `${fact.label} ${format(fact.value, { unit: fact.unit })}`)
        .join(", "),
      spoken.inline(state.description),
    ].join(" ");
}

export function BeforeAfterActivity({ content, labelId, phase }: BeforeAfterProps) {
  const t = useExtracted();
  const describe = useDescribeState();
  const spoken = useSpokenText();
  const { check, fields } = content;
  const [isRevealed, setIsRevealed] = usePracticeState("isRevealed", isRevealedSchema, false);
  const afterRef = useRef<HTMLElement>(null);
  const isChecked = phase === "checked";
  const showsAfter = isRevealed || isChecked;

  useCanvasQuestion(check.kind === "numeric" && !showsAfter);

  useEffect(() => {
    if (!isRevealed) {
      return;
    }

    const frame = requestAnimationFrame(() => afterRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [isRevealed]);

  const ratios = Object.fromEntries(
    fields.before.facts.map((fact) => [
      fact.id,
      computeActivityValue(content, { output: fact.id }),
    ]),
  );

  return (
    <ActivityCanvas labelId={labelId}>
      <BeforeAfterState isAfter={false} other={fields.after} ratios={null} state={fields.before} />

      <div className="flex items-start gap-2 px-4">
        <ArrowDown aria-hidden="true" className="text-muted-foreground mt-0.5 size-4 shrink-0" />
        <p className="text-sm leading-snug font-medium">
          <LessonRichText text={fields.change} />
        </p>
      </div>

      {/* The after state holds its room from the start, so showing it or checking moves nothing. */}
      <div className="relative">
        <BeforeAfterState
          isAfter
          isHidden={!showsAfter}
          other={fields.before}
          ratios={ratios}
          ref={afterRef}
          showsChange={isChecked}
          state={fields.after}
        />

        {!showsAfter && (
          <button
            className="border-viz-accent/40 text-viz-accent hover:bg-viz-accent-soft focus-visible:ring-ring/50 absolute inset-0 flex items-center justify-center gap-2 rounded-xl border border-dashed px-4 text-sm font-semibold transition-colors outline-none select-none focus-visible:ring-[3px]"
            onClick={() => setIsRevealed(true)}
            type="button"
          >
            <BusyIcon>
              <Eye aria-hidden="true" className="size-4" />
            </BusyIcon>
            {t("Show after: {label}", { label: fields.after.label })}
          </button>
        )}
      </div>

      <ActivityTextAlternative>
        {describe(fields.before)} {spoken.inline(fields.change)}{" "}
        {showsAfter ? describe(fields.after) : t("The after state is hidden until you show it.")}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}
