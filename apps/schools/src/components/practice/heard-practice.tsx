"use client";

import { type showQuestion } from "@zoonk/core/schools/work/show-question";
import { AnswerFeelContext, useQuestionRunFeel } from "@zoonk/learn/_components/answer-feel";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { type TaskSegment } from "@zoonk/learn/_components/task-header";
import { TaskActionBar, TaskActions } from "@zoonk/learn/_components/task-layout";
import { VERDICT_TONE } from "@zoonk/learn/_components/verdict-bar";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import {
  type AskedByVoice,
  HeardQuestion,
  HeardQuestions,
} from "@zoonk/player/lesson/heard/heard-question";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { safeAsync } from "@zoonk/utils/error";
import { ArrowRightIcon, CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { HeardHeaderEnd } from "../heard/heard-header-end";
import { EndLabel } from "../lesson/course-end";
import { type PracticeRun } from "./use-practice-run";

type Asked = Pick<
  ReturnType<typeof showQuestion>,
  "heard" | "image" | "options" | "question" | "questionId"
>;

type Said = { isCorrect: boolean; reason: string; rightIndex: number | null };

/** All of them, or null for work somebody reads. */
export function listHeard(questions: readonly Asked[]): AskedByVoice[] | null {
  const heard = questions.flatMap(({ heard: voice, image, options, question, questionId }) =>
    voice && options ? [{ heard: voice, image, options, question, questionId }] : [],
  );

  return heard.length > 0 && heard.length === questions.length ? heard : null;
}

/** One question: an answer to touch, a check, why, and on to the next. */
function Turn({
  answered,
  index,
  onNext,
  question,
  questions,
  run,
}: {
  /** What each got so far, in order. */
  answered: readonly (boolean | null)[];
  index: number;
  onNext: (isCorrect: boolean) => Promise<boolean>;
  question: AskedByVoice;
  questions: readonly AskedByVoice[];
  run: PracticeRun;
}) {
  const t = useExtracted();
  const failed = useChangeSaveFailed();
  const [picked, setPicked] = useState<number | null>(null);
  const [said, setSaid] = useState<Said | null>(null);
  const startedAt = useFirstValue(() => Date.now());
  const [isBusy, startTransition] = useTransition();
  const feel = useQuestionRunFeel({ check: said, isCorrect: said?.isCorrect ?? null });

  const check = () =>
    startTransition(async () => {
      const { data: outcome } = await safeAsync(() =>
        run.answer({
          answer: { selectedIndex: picked ?? 0 },
          durationMs: Date.now() - startedAt,
          questionId: question.questionId,
        }),
      );

      // Another tab answered it first, and that one stands.
      if (outcome?.status === "alreadyAnswered") {
        await safeAsync(() => onNext(false));
        return;
      }

      if (outcome?.status !== "answered") {
        failed();
        return;
      }

      const { correctAnswer, explanation, isCorrect } = outcome.feedback;

      setSaid({
        isCorrect,
        reason: explanation ?? "",
        rightIndex:
          correctAnswer && "selectedIndex" in correctAnswer ? correctAnswer.selectedIndex : null,
      });
    });

  const goOn = () =>
    startTransition(async () => {
      const { data: isSaved } = await safeAsync(() => onNext(said?.isCorrect ?? false));

      if (!isSaved) {
        failed();
      }
    });

  return (
    <TaskFrame
      bar={
        <TaskActionBar
          tone={said ? VERDICT_TONE[said.isCorrect ? "correct" : "incorrect"] : undefined}
        >
          <TaskActions>
            <EnterButton busy={isBusy} disabled={picked === null} onClick={said ? goOn : check}>
              <EndLabel icon={said ? ArrowRightIcon : CheckIcon} isHeard>
                {said
                  ? t({
                      description: "[navigation-action] Goes to the next question.",
                      message: "Next",
                    })
                  : t("Check")}
              </EndLabel>
            </EnterButton>
          </TaskActions>
        </TaskActionBar>
      }
      exitHref="/today"
      headerEnd={<HeardHeaderEnd />}
      progress={{
        label: t({
          description: "[question-label] The questions of a test.",
          message: "Questions",
        }),
        segments: questions.map((_, place): TaskSegment => {
          const isRight = place === index ? (said?.isCorrect ?? null) : (answered[place] ?? null);

          if (isRight !== null) {
            return isRight ? "right" : "wrong";
          }

          return place === index ? "current" : "ahead";
        }),
        value: (index / questions.length) * 100,
      }}
    >
      <AnswerFeelContext value={feel}>
        <HeardQuestion onPick={setPicked} picked={picked} question={question} verdict={said} />
      </AnswerFeelContext>
      <p className="sr-only" role="status">
        {said && (said.isCorrect ? t("Correct!") : t("Not quite"))} {said?.reason}
      </p>
    </TaskFrame>
  );
}

/** A teacher's practice for a child who doesn't read yet, in the screens of their lesson. */
export function HeardPractice({
  questions,
  run,
  startsAnswered,
}: {
  questions: readonly AskedByVoice[];
  run: PracticeRun;
  /** What was answered before, in order. Null for what wasn't. */
  startsAnswered: readonly (boolean | null)[];
}) {
  const [answered, setAnswered] = useState(startsAnswered);
  const index = Math.max(answered.indexOf(null), 0);
  const question = questions[index];

  const next = async (isCorrect: boolean) => {
    const after = answered.map((one, place) => (place === index ? isCorrect : one));

    if (after.every((one) => one !== null)) {
      return run.finish();
    }

    setAnswered(after);
    globalThis.scrollTo({ top: 0 });
    return true;
  };

  return (
    question && (
      <HeardQuestions questions={questions}>
        <Turn
          answered={answered}
          index={index}
          key={question.questionId}
          onNext={next}
          question={question}
          questions={questions}
          run={run}
        />
      </HeardQuestions>
    )
  );
}
