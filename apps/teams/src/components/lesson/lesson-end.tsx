"use client";

import { useCompany } from "@/components/app/company-context";
import { TeamsLink } from "@/components/app/teams-link";
import { useWhatsLeft } from "@/components/given/use-whats-left";
import { QuietLine } from "@/components/practice/practice-parts";
import { getCompanyPath } from "@/lib/company-paths";
import { getLessonPath, getPracticePath } from "@/lib/learn-paths";
import { getOwnCoursePath, toOwnZoonk } from "@/lib/own-zoonk";
import { getFinishPath } from "@/lib/required-paths";
import { PRACTICE_MINUTES } from "@zoonk/core/practice/practice-minutes";
import { type FinishedLesson } from "@zoonk/core/teams/lessons/finish-lesson";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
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
import { type LessonEndSlotProps } from "@zoonk/player/lesson/lesson-player-context";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, EyeOffIcon, RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { DidItHelp } from "./did-it-help";

type EndPlace = {
  company: string;
  courseTitle: string;
  givenId: string;
  lessonTitle: string;
  situationId: string | null;
};

function AnswerMarks({ right, wrong }: Pick<FinishedLesson, "right" | "wrong">) {
  const t = useExtracted();

  const marks = [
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
  ].filter(({ count }) => count > 0);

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

/** It never leaves this screen. */
function Missed({ missed }: Pick<FinishedLesson, "missed">) {
  const t = useExtracted();

  return missed.length > 0 ? (
    <section className="flex flex-col gap-2">
      <ListGroup as="ul">
        {missed.map(({ answer, question }) => (
          <li key={question}>
            <ListRow>
              <ListRowContent className="py-3">
                <ListRowTitle>{question}</ListRowTitle>
                {answer && <ListRowDescription>{answer}</ListRowDescription>}
              </ListRowContent>
            </ListRow>
          </li>
        ))}
      </ListGroup>
      <QuietLine icon={<EyeOffIcon aria-hidden="true" />}>
        {t({
          description: "Under the questions somebody missed in a test at work.",
          message: "Only you see these",
        })}
      </QuietLine>
    </section>
  ) : null;
}

type Next = { href: string; label: string; title: string | null };

function useNext({ finished, place }: { finished: FinishedLesson; place: EndPlace }): Next | null {
  const t = useExtracted();
  const { company, givenId, situationId } = place;
  const { next, waitsFor } = finished;

  if (next) {
    return {
      href: getLessonPath({ company, givenId, lessonId: next.id }),
      label: t("Next lesson"),
      title: next.title,
    };
  }

  if (waitsFor[0] === "practice" && situationId) {
    return {
      href: getPracticePath({ company, situationId, workId: givenId }),
      label: t({
        description: "A button. Opens a conversation to practice, the last part of a course.",
        message: "Practice it",
      }),
      title: null,
    };
  }

  return waitsFor.length > 0
    ? {
        href: getFinishPath(company, givenId),
        label: t({
          description: "A button. Opens a course's page, which says what's left of it.",
          message: "What’s left",
        }),
        title: null,
      }
    : null;
}

function EndActions({
  finished,
  onTryAgain,
  place,
}: {
  finished: FinishedLesson;
  onTryAgain: () => void;
  place: EndPlace;
}) {
  const t = useExtracted();
  const next = useNext({ finished, place });
  const today = getCompanyPath(place.company);

  const done = t({
    description: "[button] Leaves a finished lesson for the Today page.",
    message: "Done",
  });

  if (finished.passed !== false && !next) {
    return (
      <EnterLink href={today} link={TeamsLink}>
        <TaskActionLabel>{done}</TaskActionLabel>
      </EnterLink>
    );
  }

  return (
    <>
      <TeamsLink
        className={cn(
          buttonVariants({ size: "xl", variant: "outline" }),
          TASK_WRAPPING_ACTION_CLASS,
        )}
        href={today}
      >
        <TaskActionLabel>{done}</TaskActionLabel>
      </TeamsLink>
      {finished.passed === false ? (
        <EnterButton onClick={onTryAgain}>
          <TaskActionLabel>{t("Try again")}</TaskActionLabel>
        </EnterButton>
      ) : (
        next && (
          <EnterLink href={next.href} link={TeamsLink}>
            <TaskActionLabel>{next.label}</TaskActionLabel>
          </EnterLink>
        )
      )}
    </>
  );
}

function useEndTitle({ finished, place }: { finished: FinishedLesson; place: EndPlace }): string {
  const t = useExtracted();
  const isCourseDone = !finished.next && finished.waitsFor.length === 0;

  if (finished.passed === false) {
    return t({
      description:
        "[goal-status] Title after a test at work that wasn't enough to pass. They try again.",
      id: "notYet",
      message: "Not yet",
    });
  }

  if (isCourseDone) {
    return t({
      description: "Title at the end of a course's last part. {title} is the course.",
      message: "You finished {title}",
      values: { title: place.courseTitle },
    });
  }

  return finished.passed
    ? t({ description: "Title after passing a test at work.", message: "You passed" })
    : place.lessonTitle;
}

function KeepGoing({ keepGoing }: { keepGoing: NonNullable<FinishedLesson["keepGoing"]> }) {
  const t = useExtracted();
  const open = useCompany();

  return open ? (
    <ListGroup>
      <ListRowLink
        href={toOwnZoonk(open.ownZoonkUrl, getOwnCoursePath(keepGoing))}
        prefetch={false}
      >
        <ListRowContent>
          <ListRowTitle>
            {t({
              description:
                "Row at the end of a course somebody took at work: opens the rest of it on their private Zoonk.",
              message: "Keep going by yourself",
            })}
          </ListRowTitle>
          <ListRowDescription>{t("What you did here doesn’t show there")}</ListRowDescription>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
  ) : null;
}

/** The lessons are done and the course isn't. */
function WhatsLeft({ waitsFor: [first] }: Pick<FinishedLesson, "waitsFor">) {
  const toWords = useWhatsLeft();
  const words = toWords({ lessons: 0, minutes: PRACTICE_MINUTES, waitsFor: first ?? null });
  return words && <p className="text-base font-medium text-pretty">{words}</p>;
}

/** No score, no prize and nothing to come back for. */
function LessonEnd({
  completion,
  finished,
  onRetry,
  onTryAgain,
  place,
}: Pick<LessonEndSlotProps, "completion" | "onRetry"> & {
  finished: FinishedLesson;
  onTryAgain: () => void;
  place: EndPlace;
}) {
  const t = useExtracted();
  const title = useEndTitle({ finished, place });

  const isCourseDone =
    finished.passed !== false && !finished.next && finished.waitsFor.length === 0;

  if (completion.status === "failed") {
    return <FailedMoment failures={completion.failures} onRetry={onRetry} />;
  }

  return (
    <>
      <TaskBody className="gap-8">
        <MomentHeader title={title} />
        <AnswerMarks right={finished.right} wrong={finished.wrong} />
        {finished.passed !== null && <Missed missed={finished.missed} />}
        {finished.passed !== false && finished.next && (
          <p className="flex flex-col gap-1">
            <span className="text-muted-foreground text-sm">{t("Next lesson")}</span>
            <span className="text-base font-medium text-pretty">{finished.next.title}</span>
          </p>
        )}
        {finished.passed !== false && !finished.next && <WhatsLeft waitsFor={finished.waitsFor} />}
        {isCourseDone && <DidItHelp company={place.company} givenId={place.givenId} />}
        {isCourseDone && finished.keepGoing && <KeepGoing keepGoing={finished.keepGoing} />}
      </TaskBody>
      <TaskActionBar>
        <TaskActions>
          <EndActions finished={finished} onTryAgain={onTryAgain} place={place} />
        </TaskActions>
      </TaskActionBar>
    </>
  );
}

export function renderLessonEnd({
  completion,
  finished,
  onRetry,
  ...props
}: Omit<React.ComponentProps<typeof LessonEnd>, "finished"> & { finished: FinishedLesson | null }) {
  if (completion.status === "failed") {
    return <FailedMoment failures={completion.failures} onRetry={onRetry} />;
  }

  return finished && completion.status === "saved" ? (
    <LessonEnd completion={completion} finished={finished} onRetry={onRetry} {...props} />
  ) : (
    <LessonEndWait />
  );
}

function LessonEndWait() {
  const t = useExtracted();
  return <PendingMoment action={t("Next lesson")} />;
}
