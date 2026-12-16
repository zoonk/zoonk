"use client";

import { type LanguageProgressView } from "@zoonk/core/view-models/language/language-view-contract";
import { useExtracted } from "next-intl";

export function NoLessonLevel() {
  const t = useExtracted();

  return t({
    description: "[stat-placeholder] A stat without a value yet",
    id: "lessonLevelPending",
    message: "Not yet",
  });
}

export function LevelValue({ progress: { level, target } }: { progress: LanguageProgressView }) {
  const t = useExtracted();

  return (
    <>
      <span aria-hidden="true">
        {level ? (
          level.label
        ) : (
          <span className="text-lg">
            <NoLessonLevel />
          </span>
        )}
        {target && (
          <span className="text-muted-foreground text-base tracking-normal whitespace-nowrap">
            {" → "}
            {target.label}
          </span>
        )}
      </span>
      <span className="sr-only">
        {t("Lesson level")} {level ? level.label : <NoLessonLevel />}
        {target && `, ${t("Goal {level}", { level: target.label })}`}
      </span>
    </>
  );
}
