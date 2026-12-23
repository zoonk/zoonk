"use client";

import { SchoolLink } from "@/components/app/school-link";
import { type LessonEnd as End, openNextLesson } from "@/lib/lesson/student-lesson-requests";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import {
  TASK_WRAPPING_ACTION_CLASS,
  TaskActionBar,
  TaskActionLabel,
  TaskActions,
  TaskBody,
} from "@zoonk/learn/_components/task-layout";
import { FailedMoment } from "@zoonk/learn/session/failed-moment";
import { MomentHeader } from "@zoonk/learn/session/moment-header";
import { PendingMoment } from "@zoonk/learn/session/pending-moment";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { type LessonEndSlotProps } from "@zoonk/player/lesson/lesson-player-context";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { CheckIcon, MailIcon, RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

type Mark = { className: string; count: number; icon: typeof CheckIcon; label: string };

/** Each answer is one mark, so the row is as long as what they did. */
function AnswerMarks({ finished: { right, waiting, wrong } }: Pick<End, "finished">) {
  const t = useExtracted();

  const marks: Mark[] = [
    {
      className: "bg-success text-background",
      count: right,
      icon: CheckIcon,
      label: t("{count, plural, one {# right answer} other {# right answers}}", { count: right }),
    },
    {
      className: "bg-warning text-background",
      count: wrong,
      icon: RotateCcwIcon,
      label: t("{count, plural, one {# to see again} other {# to see again}}", { count: wrong }),
    },
    {
      className: "bg-foreground text-background",
      count: waiting,
      icon: MailIcon,
      label: t("{count, plural, one {# for your teacher} other {# for your teacher}}", {
        count: waiting,
      }),
    },
  ].filter((mark) => mark.count > 0);

  return (
    <ul className="flex flex-col gap-5">
      {marks.map(({ className, count, icon: Icon, label }) => (
        <li className="flex flex-col gap-2" key={label}>
          <span aria-hidden="true" className="flex flex-wrap gap-1.5">
            {Array.from({ length: count }, (_, index) => (
              <span
                className={cn(
                  "flex size-7 items-center justify-center rounded-full forced-color-adjust-none",
                  className,
                )}
                key={index}
              >
                <Icon className="size-4 stroke-[2.5]" />
              </span>
            ))}
          </span>
          <span className="text-muted-foreground text-sm">{label}</span>
        </li>
      ))}
    </ul>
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

  const done = t({
    description: "[button] Leaves a finished lesson for the Today page.",
    message: "Done",
  });

  if (!next || !courseId) {
    return (
      <EnterLink href="/today" link={SchoolLink}>
        <TaskActionLabel>{done}</TaskActionLabel>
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
      <SchoolLink
        className={cn(
          buttonVariants({ size: "xl", variant: "outline" }),
          TASK_WRAPPING_ACTION_CLASS,
        )}
        href="/today"
      >
        <TaskActionLabel>{done}</TaskActionLabel>
      </SchoolLink>
      <EnterButton busy={isOpening} onClick={open}>
        <TaskActionLabel>{t("Next lesson")}</TaskActionLabel>
      </EnterButton>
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

  return (
    <>
      <TaskBody className="gap-8">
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
