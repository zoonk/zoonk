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
    <span className="flex flex-col gap-1">
      <span className="text-muted-foreground text-sm font-medium tracking-normal">
        {t("Lesson level")}
      </span>
      <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        {level ? (
          level.label
        ) : (
          <span className="text-lg">
            <NoLessonLevel />
          </span>
        )}
        {target && (
          <span className="text-muted-foreground text-base tracking-normal">
            {t("Goal {level}", { level: target.label })}
          </span>
        )}
      </span>
    </span>
  );
}
