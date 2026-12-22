"use client";

import { requestCourseAction } from "@/lib/dashboard/course-actions";
import { type CourseAsk } from "@zoonk/core/brands/problems/request-course";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

/** Has a course written and opens it, where its lessons show up as they're named. */
export function useWriteCourse() {
  const t = useExtracted();
  const router = useRouter();
  const [starting, startTransition] = useTransition();

  function write(ask: CourseAsk) {
    startTransition(async () => {
      const { data } = await safeAsync(() => requestCourseAction(ask));

      if (data?.status === "ready") {
        router.push(`/dashboard/courses/${data.courseId}`);
        return;
      }

      showErrorToast(
        data?.status === "limitReached"
          ? t("Your monthly limit is full. Raise it to write a new course.")
          : t("That didn’t work. Try again."),
      );
    });
  }

  return { starting, write };
}
