"use client";

import { SchoolLink } from "@/components/app/school-link";
import { type LessonEnd as End, openNextLesson } from "@/lib/lesson/student-lesson-requests";
import { getStudentCertificatePath } from "@/lib/school-paths";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import {
  TASK_WRAPPING_ACTION_CLASS,
  TaskActionBar,
  TaskActionLabel,
  TaskActions,
  TaskBody,
} from "@zoonk/learn/_components/task-layout";
import { DrawnCertificate } from "@zoonk/learn/certificates/certificate-drawing";
import { FailedMoment } from "@zoonk/learn/session/failed-moment";
import { MomentHeader } from "@zoonk/learn/session/moment-header";
import { PendingMoment } from "@zoonk/learn/session/pending-moment";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { type LessonEndSlotProps } from "@zoonk/player/lesson/lesson-player-context";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { BuddyCheer } from "../buddy/school-buddy";
import { AnswerMarks } from "../work/answer-marks";

function DoneLink() {
  const t = useExtracted();

  return (
    <SchoolLink
      className={cn(buttonVariants({ size: "xl", variant: "outline" }), TASK_WRAPPING_ACTION_CLASS)}
      href="/today"
    >
      <TaskActionLabel>
        {t({
          description: "[button] Leaves a finished lesson for the Today page.",
          message: "Done",
        })}
      </TaskActionLabel>
    </SchoolLink>
  );
}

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
      <DoneLink />
      <EnterButton busy={isOpening} onClick={open}>
        <TaskActionLabel>{t("Next lesson")}</TaskActionLabel>
      </EnterButton>
    </>
  );
}

/** The last lesson of a course: the certificate itself is what it says. */
function CourseEnd({ certificate }: { certificate: NonNullable<End["certificate"]> }) {
  const t = useExtracted();
  const { code, completedOn, name, personId, title } = certificate;

  return (
    <>
      <TaskBody className="gap-8">
        <BuddyCheer />
        <MomentHeader title={t("Your certificate is ready")} />
        <DrawnCertificate
          className="rounded-xl"
          facts={{
            completedOn,
            courseLevel: null,
            kind: "course",
            level: null,
            recipientName: name,
            targetLanguage: null,
            title,
          }}
        />
      </TaskBody>
      <TaskActionBar>
        <TaskActions>
          <DoneLink />
          <EnterLink href={getStudentCertificatePath({ code, personId })} link={SchoolLink}>
            <TaskActionLabel>{t("Open certificate")}</TaskActionLabel>
          </EnterLink>
        </TaskActions>
      </TaskActionBar>
    </>
  );
}

/** What they did and what's next. No score, no prize and nothing to come back for. */
function LessonEnd({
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
  const t = useExtracted();

  if (completion.status === "failed") {
    return <FailedMoment failures={completion.failures} onRetry={onRetry} />;
  }

  if (completion.status === "saving" || !end) {
    return <PendingMoment action={t("Next lesson")} />;
  }

  if (end.certificate) {
    return <CourseEnd certificate={end.certificate} />;
  }

  return (
    <>
      <TaskBody className="gap-8">
        <BuddyCheer />
        <MomentHeader title={title} />
        <AnswerMarks finished={end.finished} />
        {end.next && (
          <p className="flex flex-col gap-1">
            <span className="text-muted-foreground text-sm">{t("Next lesson")}</span>
            <span className="text-base font-medium text-pretty">{end.next.title}</span>
          </p>
        )}
      </TaskBody>
      <TaskActionBar>
        <TaskActions>
          <EndActions classSubjectId={classSubjectId} courseId={courseId} next={end.next} />
        </TaskActions>
      </TaskActionBar>
    </>
  );
}

/** For the player's own end slot, which takes a function. */
export function renderLessonEnd(props: React.ComponentProps<typeof LessonEnd>) {
  return <LessonEnd {...props} />;
}
