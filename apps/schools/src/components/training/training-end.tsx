"use client";

import { SchoolLink } from "@/components/app/school-link";
import { getTrainingLessonPath } from "@/lib/school-paths";
import { getCertificateUrl } from "@/lib/training/certificate-url";
import { type TrainingLessonEnd } from "@/lib/training/training-requests";
import { type TrainingLessonPage } from "@zoonk/core/schools/training/get-training";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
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
import { type LessonEndSlotProps } from "@zoonk/player/lesson/lesson-player-context";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { AnswerMarks } from "../work/answer-marks";

type Certificate = NonNullable<TrainingLessonEnd["certificate"]>;

const HOME = "/library/training";

function DoneLink() {
  const t = useExtracted();

  return (
    <SchoolLink
      className={cn(buttonVariants({ size: "xl", variant: "outline" }), TASK_WRAPPING_ACTION_CLASS)}
      href={HOME}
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

/** The last lesson of a course: the certificate itself is what it says. */
function CourseEnd({ certificate }: { certificate: Certificate }) {
  const t = useExtracted();
  const { code, completedOn, name, title } = certificate;

  return (
    <>
      <TaskBody className="gap-8">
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
          <a
            className={cn(buttonVariants({ size: "xl" }), TASK_WRAPPING_ACTION_CLASS)}
            href={getCertificateUrl(code)}
          >
            <TaskActionLabel>{t("Open certificate")}</TaskActionLabel>
          </a>
        </TaskActions>
      </TaskActionBar>
    </>
  );
}

function TrainingEnd({
  completion,
  courseId,
  end,
  next,
  onRetry,
  title,
}: Pick<LessonEndSlotProps, "completion" | "onRetry"> &
  Pick<TrainingLessonPage, "courseId" | "next"> & {
    end: TrainingLessonEnd | null;
    title: string;
  }) {
  const t = useExtracted();

  if (completion.status === "failed") {
    return <FailedMoment failures={completion.failures} onRetry={onRetry} />;
  }

  if (completion.status === "saving" || !end) {
    return <PendingMoment action={t("Next lesson")} />;
  }

  if (end.certificate && !next) {
    return <CourseEnd certificate={end.certificate} />;
  }

  return (
    <>
      <TaskBody className="gap-8">
        <MomentHeader title={title} />
        <AnswerMarks finished={end.finished} />
        {next && (
          <p className="flex flex-col gap-1">
            <span className="text-muted-foreground text-sm">{t("Next lesson")}</span>
            <span className="text-base font-medium text-pretty">{next.title}</span>
          </p>
        )}
      </TaskBody>
      <TaskActionBar>
        <TaskActions>
          {next && <DoneLink />}
          <EnterLink
            href={next ? getTrainingLessonPath({ courseId, lessonId: next.id }) : HOME}
            link={SchoolLink}
          >
            <TaskActionLabel>
              {next
                ? t("Next lesson")
                : t({
                    description: "[button] Leaves a finished lesson for the Today page.",
                    message: "Done",
                  })}
            </TaskActionLabel>
          </EnterLink>
        </TaskActions>
      </TaskActionBar>
    </>
  );
}

/** For the player's own end slot, which takes a function. */
export function renderTrainingEnd(props: React.ComponentProps<typeof TrainingEnd>) {
  return <TrainingEnd {...props} />;
}
