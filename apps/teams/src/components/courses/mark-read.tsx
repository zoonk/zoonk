"use client";

import { markLessonReadAction } from "@/lib/actions/training-actions";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect } from "react";

/** Says a lesson was opened once it's on screen, never when the page is only read ahead of a tap. */
export function MarkRead({
  company,
  lessonId,
  trainingId,
}: {
  company: string;
  lessonId: string;
  trainingId: string;
}) {
  useEffect(() => {
    void safeAsync(() => markLessonReadAction(company, { lessonId, trainingId }));
  }, [company, lessonId, trainingId]);

  return null;
}
