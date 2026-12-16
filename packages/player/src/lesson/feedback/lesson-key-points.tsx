"use client";

import { FeedbackLine } from "@zoonk/learn/_components/feedback-line";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, MinusIcon } from "lucide-react";
import { useExtracted } from "next-intl";

export function LessonKeyPoints({ keyPoints }: { keyPoints: { met: boolean; text: string }[] }) {
  const t = useExtracted();
  const met = keyPoints.filter((point) => point.met).length;

  return (
    <div className="flex flex-col gap-2" data-slot="lesson-key-points">
      <p className="text-muted-foreground text-sm font-medium">
        {t("{met} of {total, plural, =0 {# key points} one {# key point} other {# key points}}", {
          met: String(met),
          total: keyPoints.length,
        })}
      </p>

      <ul className="flex flex-col gap-1.5">
        {keyPoints.map((point) => (
          <li className="flex items-start gap-2 text-sm" key={point.text}>
            {point.met ? (
              <CheckIcon aria-hidden="true" className="text-success mt-0.5 size-4 shrink-0" />
            ) : (
              <MinusIcon
                aria-hidden="true"
                className="text-muted-foreground mt-0.5 size-4 shrink-0"
              />
            )}
            <span className={cn(!point.met && "text-muted-foreground")}>
              <FeedbackLine kind={point.met ? "stated" : "missing"}>
                <LessonRichText text={point.text} />
              </FeedbackLine>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
