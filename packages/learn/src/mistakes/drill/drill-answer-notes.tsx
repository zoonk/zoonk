"use client";

import { HandIcon, TriangleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { LessonRichText } from "../../rich-text/lesson-rich-text";
import { type Drill } from "./drill-types";

export function DrillAnswerNotes({
  drill,
  notSure,
  trap,
}: {
  drill: Drill | null;
  notSure: boolean;
  trap: string | null;
}) {
  const t = useExtracted();

  return (
    <>
      {notSure && drill?.kind === "noGuessing" && (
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
