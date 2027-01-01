"use client";

import { SchoolLink } from "@/components/app/school-link";
import { type LessonEnd as End, openNextLesson } from "@/lib/lesson/student-lesson-requests";
import { getStudentCertificatePath } from "@/lib/school-paths";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { type LessonEndSlotProps } from "@zoonk/player/lesson/lesson-player-context";
import { safeAsync } from "@zoonk/utils/error";
import { ArrowRightIcon, AwardIcon, HomeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { BuddyCheer } from "../buddy/school-buddy";
import { CourseEnd, DoneLink, EndLabel } from "./course-end";
import { LessonResult } from "./lesson-result";

function EndActions({
  classSubjectId,
  courseId,
  isHeard,
  next,
}: Pick<End, "next"> & { classSubjectId: string; courseId: string | null; isHeard: boolean }) {
  const t = useExtracted();
  const router = useRouter();
  const saveFailed = useChangeSaveFailed();
  const [isOpening, startOpening] = useTransition();

  if (!next || !courseId) {
    return (
      <EnterLink href="/today" link={SchoolLink}>
        <EndLabel icon={HomeIcon} isHeard={isHeard}>
          {t({
            description: "[button] Leaves a finished lesson for the Today page.",
            message: "Done",
          })}
        </EndLabel>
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
      <DoneLink href="/today" isHeard={isHeard} />
      <EnterButton busy={isOpening} onClick={open}>
        <EndLabel icon={ArrowRightIcon} isHeard={isHeard}>
          {t("Next lesson")}
        </EndLabel>
      </EnterButton>
    </>
  );
}

function LastLessonEnd({
  certificate,
  isHeard,
}: {
  certificate: NonNullable<End["certificate"]>;
  isHeard: boolean;
}) {
  const t = useExtracted();
  const { code, personId } = certificate;

  return (
    <CourseEnd
      action={
        <EnterLink href={getStudentCertificatePath({ code, personId })} link={SchoolLink}>
          <EndLabel icon={AwardIcon} isHeard={isHeard}>
            {t("Open certificate")}
          </EndLabel>
        </EnterLink>
      }
      certificate={certificate}
      cheer={<BuddyCheer />}
      href="/today"
      isHeard={isHeard}
    />
  );
}

export function renderLessonEnd({
  classSubjectId,
  completion,
  courseId,
  end,
  isHeard,
  onRetry,
  title,
}: Pick<LessonEndSlotProps, "completion" | "onRetry"> & {
  classSubjectId: string;
  courseId: string | null;
  end: End | null;
  /** For a child who doesn't read yet. */
  isHeard: boolean;
  title: string;
}) {
  if (completion.status === "saved" && end?.certificate) {
    return <LastLessonEnd certificate={end.certificate} isHeard={isHeard} />;
  }

  const next = end?.next ?? null;

  return (
    <LessonResult
      cheer={<BuddyCheer />}
      completion={completion}
      finished={end?.finished}
      // A child who doesn't read yet has only what they can hear or know by its picture.
      goal={isHeard ? null : end?.goal}
      next={next}
      onRetry={onRetry}
      title={title}
    >
      <EndActions
        classSubjectId={classSubjectId}
        courseId={courseId}
        isHeard={isHeard}
        next={next}
      />
    </LessonResult>
  );
}
