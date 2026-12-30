"use client";

import { requestTeamCourseAction } from "@/lib/dashboard/course-actions";
import { type TeamCourseAsk } from "@zoonk/core/brands/courses/request-team-course";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

/** Has a course written for the team and opens it, where its lessons show up as they're named. */
export function useWriteCourse() {
  const t = useExtracted();
  const router = useRouter();
  const [starting, startTransition] = useTransition();

  /** `prepare` says whether what the course is written from got here; it tells the person when not. */
  function write(ask: TeamCourseAsk, prepare?: () => Promise<boolean>) {
    startTransition(async () => {
      const prepared = prepare ? await safeAsync(prepare) : { data: true };

      if (!prepared.data) {
        return;
      }

      const { data } = await safeAsync(() => requestTeamCourseAction(ask));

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
