"use client";

import { openNextLesson } from "@/lib/lesson/student-lesson-requests";
import {
  getLessonPath,
  getOwnTestPath,
  getOwnWorkPath,
  getPracticePath,
  getReadPath,
  getTestToTakePath,
} from "@/lib/school-paths";
import { type DayItem } from "@zoonk/core/schools/student/day-contract";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { safeAsync } from "@zoonk/utils/error";
import { useTransition } from "react";

/** Null for a lesson the class hasn't opened yet, which has no address until a press makes it. */
export function getItemHref({ hasWords, kind, opens }: DayItem) {
  if ("resultsOf" in opens) {
    return getOwnTestPath(opens.resultsOf);
  }

  if (!("assignmentId" in opens)) {
    return null;
  }

  if (kind === "test") {
    return getTestToTakePath(opens.assignmentId);
  }

  if (hasWords || kind === "file" || kind === "writing") {
    return getOwnWorkPath(opens.assignmentId);
  }

  if (kind === "readAloud") {
    return getReadPath(opens.assignmentId);
  }

  return kind === "practice"
    ? getPracticePath(opens.assignmentId)
    : getLessonPath(opens.assignmentId);
}

/** Where something opens. A lesson the class hasn't opened yet has no address until a press makes it. */
export function useOpenItem(item: DayItem): {
  href: string | null;
  isOpening: boolean;
  open: () => void;
} {
  const router = useRouter();
  const failed = useChangeSaveFailed();
  const [isOpening, startOpening] = useTransition();
  const { opens } = item;

  const open = () =>
    startOpening(async () => {
      if (!("lessonId" in opens)) {
        return;
      }

      const { data: assignmentId } = await safeAsync(() => openNextLesson(opens));

      if (assignmentId) {
        router.push(getLessonPath(assignmentId));
      } else {
        failed();
      }
    });

  return { href: getItemHref(item), isOpening, open };
}
