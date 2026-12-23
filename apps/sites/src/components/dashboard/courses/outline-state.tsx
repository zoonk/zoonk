"use client";

import { type BrandCourseDetail } from "@zoonk/core/brands/courses/get-brand-course";
import { usePoll } from "@zoonk/learn/_utils/use-poll";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useExtracted } from "next-intl";
import { useWriteCourse } from "./use-write-course";

const ASK_EVERY_MS = 4000;

/** What a course without its lessons yet is waiting for, watched until they're named. */
export function OutlineState({
  id,
  outline,
  problemId,
  teamOnly,
}: Pick<BrandCourseDetail, "id" | "outline" | "problemId" | "teamOnly">) {
  const t = useExtracted();
  const router = useRouter();
  const { starting, write } = useWriteCourse();

  const again = teamOnly ? { courseId: id } : problemId && { problemId };

  usePoll({
    active: outline === "writing",
    intervalMs: ASK_EVERY_MS,
    onPoll: () => router.refresh(),
    startNow: false,
  });

  if (outline === "writing") {
    return (
      <p className="flex items-center gap-2.5" role="status">
        <Spinner aria-hidden="true" />
        {t("Planning the lessons…")}
      </p>
    );
  }

  return outline === "failed" ? (
    <div className="flex flex-col items-start gap-4">
      <p>{t("We couldn’t plan these lessons.")}</p>
      {again && (
        <Button busy={starting} onClick={() => write(again)} variant="outline">
          {t("Try again")}
        </Button>
      )}
    </div>
  ) : null;
}
