"use client";

import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { Button } from "@zoonk/ui/components/button";
import { Lightbulb } from "lucide-react";
import { useExtracted } from "next-intl";
import { z } from "zod";
import { ActivityHintRow } from "../_components/activity-hint";
import { usePracticeState } from "../_utils/use-practice-state";

const shownSchema = z.int().nonnegative();

type Hint = { hint: string; mistake: string };

export function PatternHint({ hint, literalNumbers }: { hint: Hint; literalNumbers: boolean }) {
  return (
    <li>
      <ActivityHintRow>
        <span className="font-semibold after:content-[':_']">
          <LessonRichText literalNumbers={literalNumbers} text={hint.mistake} />
        </span>
        <LessonRichText literalNumbers={literalNumbers} text={hint.hint} />
      </ActivityHintRow>
    </li>
  );
}

/** The hints a learner asked for stay through a check; the rest are in Explain. */
export function PatternHints({
  hints,
  isChecked,
  literalNumbers,
}: {
  hints: readonly Hint[];
  isChecked: boolean;
  literalNumbers: boolean;
}) {
  const t = useExtracted();
  const [shown, setShown] = usePracticeState("shown", shownSchema, 0);
  const visible = hints.slice(0, shown);
  const hasMore = shown < hints.length;

  if (visible.length === 0 && !hasMore) {
    return null;
  }

  return (
    <div className="flex flex-col gap-2" data-slot="pattern-hints">
      {visible.length > 0 && (
        <ul aria-live="polite" className="flex flex-col gap-2">
          {visible.map((item) => (
            <PatternHint hint={item} key={item.mistake} literalNumbers={literalNumbers} />
          ))}
        </ul>
      )}

      {hasMore && (
        <Button
          className="self-start"
          disabled={isChecked}
          onClick={() => setShown((count) => count + 1)}
          size="lg"
          variant="outline"
        >
          <Lightbulb aria-hidden="true" />
          {shown === 0 ? t("Show a hint") : t("Show another hint")}
        </Button>
      )}
    </div>
  );
}
