"use client";

import { HandIcon, TriangleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { LessonRichText } from "../../rich-text/lesson-rich-text";
import { type Drill } from "./drill-types";

type DrillAnswer = { drill: Drill | null; notSure: boolean; trap: string | null };

function praisesNotGuessing({ drill, notSure }: DrillAnswer): boolean {
  return notSure && drill?.kind === "noGuessing";
}

export function hasDrillAnswerNotes(answer: DrillAnswer): boolean {
  return praisesNotGuessing(answer) || Boolean(answer.trap);
}

export function DrillAnswerNotes({ drill, notSure, trap }: DrillAnswer) {
  const t = useExtracted();

  return (
    <>
      {praisesNotGuessing({ drill, notSure, trap }) && (
        <p className="flex items-start gap-2 text-sm">
          <HandIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {t("Good call. Saying you're not sure beats a guess.")}
        </p>
      )}

      {trap && (
        <p className="text-muted-foreground flex items-start gap-2 text-sm">
          <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>
            <span className="font-medium">{t("The trap:")}</span> <LessonRichText text={trap} />
          </span>
        </p>
      )}
    </>
  );
}
