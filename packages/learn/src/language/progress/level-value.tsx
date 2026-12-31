"use client";

import { useExtracted } from "next-intl";

export function NoLessonLevel() {
  const t = useExtracted();

  return t({
    description: "[stat-placeholder] A stat without a value yet",
    id: "lessonLevelPending",
    message: "Not yet",
  });
}
