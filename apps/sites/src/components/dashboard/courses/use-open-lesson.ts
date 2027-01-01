"use client";

import {
  type BrandCourseDetail,
  type OutlineLesson,
} from "@zoonk/core/brands/courses/get-brand-course";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useTransition } from "react";
import { MISSING_PARAM, toLessonHref } from "./lesson-href";
import { useAddPart } from "./use-add-part";

/** Opens a lesson of the page's course at what it lacks. One a translation has nowhere yet is added first. */
export function useOpenLesson({ chapters, id: courseId }: BrandCourseDetail) {
  const router = useRouter();
  const { add, adding } = useAddPart();
  const [leaving, startTransition] = useTransition();
  const own = chapters.find(({ isNamed }) => isNamed);

  function open({ id, isNamed, originalId, title }: OutlineLesson) {
    if (isNamed) {
      const href = toLessonHref({ courseId, id, teamOnly: false });
      startTransition(() => router.push(`${href}&${MISSING_PARAM}=1`));
    } else if (own && originalId) {
      add({
        courseId,
        onAdded: () => null,
        opens: true,
        // Its place is its original's, whichever chapter of this course holds it.
        part: { chapterId: own.id, kind: "lesson", originalId, title },
      });
    }
  }

  return { open, opening: adding || leaving };
}
