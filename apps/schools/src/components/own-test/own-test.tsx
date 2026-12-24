"use client";

import { SchoolLink } from "@/components/app/school-link";
import { getOwnTestPath } from "@/lib/school-paths";
import { changeOwnWork } from "@/lib/work/student-work-requests";
import { type TestToTake } from "@zoonk/core/schools/tests/own-test";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { type TaskSegment } from "@zoonk/learn/_components/task-header";
import {
  TaskActionLabel,
  TaskActions,
  TaskStopMessage,
} from "@zoonk/learn/_components/task-layout";
import { formatClock } from "@zoonk/learn/_utils/clock";
import { useTimeLeft } from "@zoonk/learn/_utils/use-time-left";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { CalendarDaysIcon, CheckIcon, ChevronLeftIcon, LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { TalkMenu } from "../safety/talk-menu";
import { TestQuestion } from "./test-question";
import { type OpenTest, useTestRun } from "./use-test-run";

/** What stands where the questions would be: before its time, after it, or once it's handed in. */
function TestStop({
  resultsHref,
  state,
}: {
  /** Once their teacher shared what everyone got. */
  resultsHref: string | null;
  state: Exclude<TestToTake["state"], "open">;
}) {
  const t = useExtracted();

  const { icon, title } = {
    closed: { icon: <LockIcon aria-hidden="true" />, title: t("This test has closed") },
    done: {
      icon: <CheckIcon aria-hidden="true" />,
      title: t({ description: "A student finished their test.", message: "Handed in" }),
    },
    early: { icon: <CalendarDaysIcon aria-hidden="true" />, title: t("This test isn’t open yet") },
  }[state];

  return (
    <TaskFrame
      exitHref="/today"
      footer={
        <TaskActions>
          <EnterLink href={resultsHref ?? "/today"} link={SchoolLink}>
            <TaskActionLabel>{resultsHref ? t("See how it went") : t("Today")}</TaskActionLabel>
          </EnterLink>
        </TaskActions>
      }
      headerEnd={<TalkMenu />}
    >
      <div className="flex flex-1 flex-col gap-6 pt-4 pb-8">
        <TaskStopMessage heading="h1" icon={icon} title={title} />
      </div>
    </TaskFrame>
  );
}

function TestClock({ deadline, onTimeUp }: { deadline: number | null; onTimeUp: () => void }) {
  const t = useExtracted();
  const left = useTimeLeft({ deadline, onTimeUp });

  return (
    deadline !== null && (
      <p
        aria-label={t("Time left")}
        className="text-readout text-2xl leading-9"
        role="timer"
        suppressHydrationWarning
      >
        {formatClock(left)}
      </p>
    )
  );
}

/** Before the last press: each question by its number, the empty ones easy to see and to go back to. */
function LastLook({
  answered,
  onOpen,
}: {
  answered: readonly boolean[];
  onOpen: (index: number) => void;
}) {
  const t = useExtracted();
  const blanks = answered.filter((isAnswered) => !isAnswered).length;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight text-balance">
        {blanks > 0
          ? t(
              "{count, plural, one {# question has no answer yet} other {# questions have no answer yet}}",
              { count: blanks },
            )
          : t("Every question has an answer")}
      </h1>
      <ol className="flex flex-wrap gap-2.5">
        {answered.map((isAnswered, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- A question is its number here.
          <li key={index}>
            <Button
              aria-label={
                isAnswered
                  ? t("Question {number, number}, answered", { number: index + 1 })
                  : t("Question {number, number}, no answer", { number: index + 1 })
              }
              className="size-12 rounded-full text-base tabular-nums"
              onClick={() => onOpen(index)}
              variant={isAnswered ? "secondary" : "outline"}
            >
              {index + 1}
            </Button>
          </li>
        ))}
      </ol>
    </div>
  );
}

function toSegments({ answered, current }: { answered: readonly boolean[]; current: number }) {
  return answered.map((isAnswered, index): TaskSegment => {
    if (index === current) {
      return "current";
    }

    return isAnswered ? "done" : "ahead";
  });
}

function RunningTest({ open, test }: { open: OpenTest; test: TestToTake }) {
  const t = useExtracted();
  const failed = useChangeSaveFailed();
  const { isFirst, isLarge } = test;
  const run = useTestRun({ isFirst, open });
  const { answers, questions } = run;

  const [index, setIndex] = useState(() => {
    const blank = open.questions.findIndex(({ own }) => own === null);
    return blank === -1 ? open.questions.length : blank;
  });

  const [asked, setAsked] = useState(1);
  const [isMoving, startMoving] = useTransition();
  const question = isFirst ? questions[0] : questions[index];
  const answered = questions.map(({ questionId }) => answers.has(questionId));
  const isLastLook = !question;

  if (run.isOver) {
    return <TestStop resultsHref={null} state="done" />;
  }

  const move = (to: number) => {
    void run.flush();
    run.startQuestion();
    setIndex(to);
    globalThis.scrollTo({ top: 0 });
  };

  const goOn = () => {
    if (!isFirst) {
      move(index + 1);
      return;
    }

    startMoving(async () => {
      const { data: isSaved } = await safeAsync(run.flush);

      if (isSaved) {
        run.startQuestion();
        setAsked((before) => before + 1);
      }
    });
  };

  const handIn = () =>
    startMoving(async () => {
      const { data: isIn } = await safeAsync(run.handIn);

      if (!isIn) {
        failed();
      }
    });

  const label = t({
    description: "[question-label] The questions of a test.",
    message: "Questions",
  });

  return (
    <TaskFrame
      exitHref="/today"
      footer={
        <TaskActions>
          {!isFirst && index > 0 && (
            <Button
              aria-label={t({ description: "The question before.", message: "Back" })}
              onClick={() => move(index - 1)}
              size="icon-bar"
              variant="outline"
            >
              <ChevronLeftIcon aria-hidden="true" className="rtl:rotate-180" />
            </Button>
          )}
          {isLastLook ? (
            <EnterButton busy={isMoving} onClick={handIn}>
              <TaskActionLabel>
                {t({ description: "Gives finished work to the teacher.", message: "Hand in" })}
              </TaskActionLabel>
            </EnterButton>
          ) : (
            <EnterButton
              busy={isMoving}
              disabled={isFirst && !answers.has(question.questionId)}
              onClick={goOn}
            >
              <TaskActionLabel>
                {t({
                  description: "[navigation-action] Goes to the next question.",
                  message: "Next",
                })}
              </TaskActionLabel>
            </EnterButton>
          )}
        </TaskActions>
      }
      footerNote={
        run.isUnsent && <p>{t("No connection. Your answers are safe here until it’s back.")}</p>
      }
      headerEnd={<TalkMenu />}
      headerTitle={<TestClock deadline={run.deadline} onTimeUp={run.timeUp} />}
      progress={
        isFirst
          ? { label, value: ((asked - 1) / Math.max(test.questions, 1)) * 100 }
          : {
              label,
              segments: toSegments({ answered, current: index }),
              value: (answered.filter(Boolean).length / Math.max(answered.length, 1)) * 100,
            }
      }
    >
      {question ? (
        <TestQuestion
          answer={answers.get(question.questionId)}
          isLarge={isLarge}
          key={question.questionId}
          onNext={goOn}
          onSay={(said) => run.say({ ...said, questionId: question.questionId })}
          question={question}
        />
      ) : (
        <LastLook answered={isFirst ? [] : answered} onOpen={move} />
      )}
    </TaskFrame>
  );
}

function StartTest({ assignmentId, test }: { assignmentId: string; test: TestToTake }) {
  const t = useExtracted();
  const router = useRouter();
  const failed = useChangeSaveFailed();
  const [isStarting, startStarting] = useTransition();
  const { minutes, questions, title } = test;

  const start = () =>
    startStarting(async () => {
      const { data: started } = await safeAsync(() => changeOwnWork("startTest", { assignmentId }));

      if (started) {
        // Started, or no longer possible: the page read again says which.
        router.refresh();
      } else {
        failed();
      }
    });

  return (
    <TaskFrame
      exitHref="/today"
      footer={
        <TaskActions>
          <EnterButton busy={isStarting} onClick={start}>
            <TaskActionLabel>
              {t({
                description: "[start-button] Begins a lesson, a practice or a task.",
                message: "Start",
              })}
            </TaskActionLabel>
          </EnterButton>
        </TaskActions>
      }
      headerEnd={<TalkMenu />}
    >
      <div className="flex flex-1 flex-col justify-center gap-3">
        <h1 className="text-3xl font-semibold tracking-tight text-balance">{title}</h1>
        <p className="text-muted-foreground text-lg">
          {[
            t("{count, plural, one {# question} other {# questions}}", { count: questions }),
            minutes && t("{minutes, number} min", { minutes }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
    </TaskFrame>
  );
}

/** A student's test on their own screen. */
export function OwnTest({ assignmentId, test }: { assignmentId: string; test: TestToTake }) {
  const { open, seesResults, state } = test;

  if (state !== "open") {
    return (
      <TestStop
        resultsHref={state === "done" && seesResults ? getOwnTestPath(assignmentId) : null}
        state={state}
      />
    );
  }

  return open ? (
    <RunningTest key={open.workId} open={open} test={test} />
  ) : (
    <StartTest assignmentId={assignmentId} test={test} />
  );
}
