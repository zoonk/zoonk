"use client";

import { matchingRules } from "@zoonk/core/library/activities/templates/rule-board";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ActivityCanvas, ActivityCanvasLabel } from "../_components/activity-canvas";
import { ActivitySelectGrid, ActivitySelectGridItem } from "../_components/activity-select-grid";
import { type ActivityRendererProps } from "../activity-renderer";

export function RuleBoardActivity({ content, labelId, phase }: ActivityRendererProps<"ruleBoard">) {
  const t = useExtracted();
  const { fields } = content;

  const [values, setValues] = useState<Record<string, number>>(() =>
    Object.fromEntries(fields.facts.map((fact) => [fact.id, fact.initial])),
  );

  const [match] = matchingRules(fields, values);
  const shown = match ? [match] : fields.rules;

  return (
    <ActivityCanvas labelId={labelId} className="gap-4 bg-transparent p-0">
      {fields.facts.map((fact) => (
        <div className="flex flex-col gap-1.5" key={fact.id}>
          <ActivityCanvasLabel>{fact.label}</ActivityCanvasLabel>
          <ActivitySelectGrid
            label={fact.label}
            className="bg-muted flex flex-wrap gap-1 rounded-xl p-1"
          >
            {fact.options.map((option, index) => (
              <ActivitySelectGridItem
                key={option}
                disabled={phase === "checked"}
                isSelected={values[fact.id] === index}
                className="aria-pressed:bg-background flex-1 border-transparent px-2 aria-pressed:font-semibold aria-pressed:shadow-sm"
                onToggle={() => setValues({ ...values, [fact.id]: index })}
              >
                {option}
              </ActivitySelectGridItem>
            ))}
          </ActivitySelectGrid>
        </div>
      ))}
      <div role="status" className="flex flex-col gap-4">
        {shown.map((rule) => (
          <div key={rule.name} className="flex flex-col gap-2">
            <p className="font-semibold">
              {match
                ? t("{rule} applies", { rule: match.name })
                : t("{rule} doesn’t apply", { rule: rule.name })}
            </p>
            <blockquote className="border-s-2 ps-3">
              <LessonRichText text={rule.basis} />
            </blockquote>
            <ActivityCanvasLabel>{[rule.source, rule.limit].join(" · ")}</ActivityCanvasLabel>
          </div>
        ))}
      </div>
    </ActivityCanvas>
  );
}
