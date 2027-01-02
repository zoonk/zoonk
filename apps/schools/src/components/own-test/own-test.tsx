"use client";

import { getOwnTestPath } from "@/lib/school-paths";
import { changeOwnWork } from "@/lib/work/student-work-requests";
import { type TestToTake } from "@zoonk/core/schools/tests/own-test";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { type TaskSegment } from "@zoonk/learn/_components/task-header";
import { TaskActions } from "@zoonk/learn/_components/task-layout";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { HeardQuestions } from "@zoonk/player/lesson/heard/heard-question";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { ArrowRightIcon, CheckIcon, ChevronLeftIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { HeardHeaderEnd } from "../heard/heard-header-end";
import { EndLabel } from "../lesson/course-end";
import { listHeard } from "../practice/heard-practice";
import { TaskHeaderEnd } from "../safety/raised-hand";
import { SignQuestion } from "../signing/sign-question";
import { SigningChoice } from "../signing/signing-choice";
import { TestClock } from "./test-clock";
import { TestQuestion } from "./test-question";
import { SignInAgain, TestStop } from "./test-stops";
import { type OpenTest, useTestRun } from "./use-test-run";

/** Before the last press: each question by its number, the empty ones easy to see and to go back to. */
function LastLook({
  answered,
  isHeard,
  onOpen,
}: {
  answered: readonly boolean[];
  /** The numbers say it all to a child who doesn't read yet. */
  isHeard: boolean;
  onOpen: (index: number) => void;
}) {
  const t = useExtracted();
  const blanks = answered.filter((isAnswered) => !isAnswered).length;

  return (
    <div className={cn("flex flex-col gap-6", isHeard && "flex-1 items-center justify-center")}>
      <h1
        className={cn("text-2xl font-semibold tracking-tight text-balance", isHeard && "sr-only")}
      >
        {blanks > 0
          ? t(
              "{count, plural, one {# question has no answer yet} other {# questions have no answer yet}}",
              { count: blanks },
            )
          : t("Every question has an answer")}
      </h1>
      <ol className={cn("flex flex-wrap gap-2.5", isHeard && "justify-center gap-4")}>
        {answered.map((isAnswered, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- A question is its number here.
          <li key={index}>
            <Button
              aria-label={
                isAnswered
                  ? t("Question {number, number}, answered", { number: index + 1 })
                  : t("Question {number, number}, no answer", { number: index + 1 })
              }
              className={cn(
                "size-12 rounded-full text-base tabular-nums",
                isHeard && "size-16 text-2xl",
              )}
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
  const { isFirst, isHeard, isLarge, now } = test;
  const run = useTestRun({ isFirst, now, open });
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

  if (run.isSignedOut) {
    return <SignInAgain />;
  }

  if (run.isOver) {
    return <TestStop hasLost={run.hasLost} isHeard={isHeard} resultsHref={null} state="done" />;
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
              <EndLabel icon={CheckIcon} isHeard={isHeard}>
                {t({ description: "Gives finished work to the teacher.", message: "Hand in" })}
              </EndLabel>
            </EnterButton>
          ) : (
            <EnterButton
              busy={isMoving}
              disabled={isFirst && !answers.has(question.questionId)}
              onClick={goOn}
            >
              <EndLabel icon={ArrowRightIcon} isHeard={isHeard}>
                {t({
                  description: "[navigation-action] Goes to the next question.",
                  message: "Next",
                })}
              </EndLabel>
            </EnterButton>
          )}
        </TaskActions>
      }
      footerNote={
        run.isUnsent && <p>{t("No connection. Your answers are safe here until it’s back.")}</p>
      }
      headerEnd={
        <>
          <SignQuestion
            questionId={question?.questionId ?? null}
            questions={questions}
            signed={test.signed}
          />
          {isHeard ? <HeardHeaderEnd /> : <TaskHeaderEnd />}
        </>
      }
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
        <LastLook answered={isFirst ? [] : answered} isHeard={isHeard} onOpen={move} />
      )}
    </TaskFrame>
  );
}

function StartTest({ assignmentId, test }: { assignmentId: string; test: TestToTake }) {
  const t = useExtracted();
  const router = useRouter();
  const failed = useChangeSaveFailed();
  const [isStarting, startStarting] = useTransition();
  const { isAgain, isHeard, minutes, questions, title } = test;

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
            <EndLabel icon={ArrowRightIcon} isHeard={isHeard}>
              {isAgain
                ? t({
                    description: "Takes a test they already handed in once more.",
                    message: "Try again",
                  })
                : t({
                    description: "[start-button] Begins a lesson, a practice or a task.",
                    message: "Start",
                  })}
            </EndLabel>
          </EnterButton>
        </TaskActions>
      }
      headerEnd={<TaskHeaderEnd />}
    >
      <div className="flex flex-1 flex-col justify-center gap-3">
        <h1 className="text-3xl font-semibold tracking-tight text-balance">{title}</h1>
        <p className="text-muted-foreground text-lg">
          {[
            t({
              description: "[assessment-count] How many questions a test has.",
              id: "testQuestions",
              message: "{count, plural, one {# question} other {# questions}}",
              values: { count: questions },
            }),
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
  const { isHeard, open, seesResults, state } = test;

  if (state !== "open") {
    return (
      <TestStop
        isHeard={isHeard}
        resultsHref={state === "done" && seesResults ? getOwnTestPath(assignmentId) : null}
        state={state}
      />
    );
  }

  return open ? (
    <SigningChoice key={open.workId} signing={test.signed?.signing ?? null}>
      {isHeard ? (
        <HeardQuestions questions={listHeard(open.questions) ?? []}>
          <RunningTest open={open} test={test} />
        </HeardQuestions>
      ) : (
        <RunningTest open={open} test={test} />
      )}
    </SigningChoice>
  ) : (
    <StartTest assignmentId={assignmentId} test={test} />
  );
}
