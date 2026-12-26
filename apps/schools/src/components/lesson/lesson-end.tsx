"use client";

import { SchoolLink } from "@/components/app/school-link";
import { type LessonEnd as End, openNextLesson } from "@/lib/lesson/student-lesson-requests";
import { getStudentCertificatePath } from "@/lib/school-paths";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { TaskActionLabel } from "@zoonk/learn/_components/task-layout";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { type LessonEndSlotProps } from "@zoonk/player/lesson/lesson-player-context";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { BuddyCheer } from "../buddy/school-buddy";
import { CourseEnd, DoneLink } from "./course-end";
import { LessonResult } from "./lesson-result";

function EndActions({
  classSubjectId,
  courseId,
  next,
}: Pick<End, "next"> & { classSubjectId: string; courseId: string | null }) {
  const t = useExtracted();
  const router = useRouter();
  const saveFailed = useChangeSaveFailed();
  const [isOpening, startOpening] = useTransition();

  if (!next || !courseId) {
    return (
      <EnterLink href="/today" link={SchoolLink}>
        <TaskActionLabel>
          {t({
            description: "[button] Leaves a finished lesson for the Today page.",
            message: "Done",
          })}
        </TaskActionLabel>
      </EnterLink>
    );
  }

  const open = () =>
    startOpening(async () => {
      const { data: assignmentId } = await safeAsync(() =>
        openNextLesson({ classSubjectId, courseId, lessonId: next.id }),
      );

      if (assignmentId) {
        router.push(`/lesson/${assignmentId}`);
      } else {
        saveFailed();
      }
    });

  return (
    <>
      <DoneLink href="/today" />
      <EnterButton busy={isOpening} onClick={open}>
        <TaskActionLabel>{t("Next lesson")}</TaskActionLabel>
      </EnterButton>
    </>
  );
}

function LastLessonEnd({ certificate }: { certificate: NonNullable<End["certificate"]> }) {
  const t = useExtracted();
  const { code, personId } = certificate;

  return (
    <CourseEnd certificate={certificate} cheer={<BuddyCheer />} href="/today">
      <EnterLink href={getStudentCertificatePath({ code, personId })} link={SchoolLink}>
        <TaskActionLabel>{t("Open certificate")}</TaskActionLabel>
      </EnterLink>
    </CourseEnd>
  );
}

export function renderLessonEnd({
  classSubjectId,
  completion,
  courseId,
  end,
  onRetry,
  title,
}: Pick<LessonEndSlotProps, "completion" | "onRetry"> & {
  classSubjectId: string;
  courseId: string | null;
  end: End | null;
  title: string;
}) {
  if (completion.status === "saved" && end?.certificate) {
    return <LastLessonEnd certificate={end.certificate} />;
  }

  const next = end?.next ?? null;

  return (
    <LessonResult
      cheer={<BuddyCheer />}
      completion={completion}
      finished={end?.finished}
      next={next?.title}
      onRetry={onRetry}
      title={title}
    >
      <EndActions classSubjectId={classSubjectId} courseId={courseId} next={next} />
    </LessonResult>
  );
}
