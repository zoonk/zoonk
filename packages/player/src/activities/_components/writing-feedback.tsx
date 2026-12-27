"use client";

import { type ActivityReadings } from "@zoonk/core/library/activities/activity-readings";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { TryResult } from "../../lesson/feedback/try-result";

type Feedback = NonNullable<
  Extract<ActivityReadings, { kind: "shortWriting" | "speak" }>["feedback"]
>;

/** What the learner wrote or said, with the words the feedback is about marked in it. */
export function MarkedWords({ feedback, text }: { feedback?: Feedback; text: string }) {
  const start = feedback ? text.indexOf(feedback.quote) : -1;

  if (!feedback || start < 0) {
    return text;
  }

  const { kind, quote } = feedback;

  return (
    <>
      {text.slice(0, start)}
      <mark
        className={cn(
          "text-foreground rounded-meter box-decoration-clone underline underline-offset-2",
          kind === "strength" ? "bg-success/15" : "bg-warning/15",
        )}
      >
        {quote}
      </mark>
      {text.slice(start + quote.length)}
    </>
  );
}

/**
 * The one thing to say about words with no right answer: what works in them or what to change.
 * When nobody could read them, a good example takes its place.
 */
export function WritingFeedback({ feedback, sample }: { feedback?: Feedback; sample: string }) {
  const t = useExtracted();

  if (!feedback) {
    return <TryResult line={sample} tone="neutral" word={t("Example")} />;
  }

  return feedback.kind === "strength" ? (
    <TryResult
      line={feedback.explanation}
      tone="right"
      word={t({
        description: "Over what works well in a text the learner wrote or said.",
        message: "This works",
      })}
    />
  ) : (
    <TryResult
      line={feedback.explanation}
      word={t({
        description: "Over the one thing to improve in a text the learner wrote or said.",
        message: "One thing to change",
      })}
    />
  );
}
