"use client";
import { getKindPicture } from "@/components/look/kind-stickers";
import { SchoolCover } from "@/components/look/school-cover";
import { openNextLesson } from "@/lib/lesson/student-lesson-requests";
import { getLessonPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import {
  type checkLanguageStart,
  type seeMyLanguage,
} from "@zoonk/core/schools/language/placement";
import { type reviewLanguageWords } from "@zoonk/core/schools/language/review";
import { ProgressRing } from "@zoonk/learn/_components/progress-ring";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { type z } from "zod";
import { checkLanguageAction, reviewWordsAction } from "./actions";
import { StartingQuestion } from "./starting-question";

type Review = z.output<typeof reviewLanguageWords.output>;
type Word = NonNullable<Review["question"]>;
type Question = z.output<typeof checkLanguageStart.output>["question"];
export type CheckAnswer = z.input<typeof checkLanguageStart.input>["answer"];

export function StudentLesson({
  classSubjectId,
  courseId,
  language,
  name,
  seen,
}: {
  classSubjectId: string;
  courseId: string;
  language: string;
  name?: string;
  seen: z.output<typeof seeMyLanguage.output>;
}) {
  const t = useExtracted();
  const router = useRouter();
  const failed = useChangeSaveFailed();
  const [opening, begin] = useTransition();
  const { change, pending } = useChange();
  const [question, setQuestion] = useState<Question>(null);

  const [review, setReview] = useState<{
    opener: boolean;
    word: Word;
    result: Review | null;
    choice: string | null;
  } | null>(null);

  const [checked, setChecked] = useState(false);

  const {
    lesson,
    week: { minutes, target },
  } = seen;

  const start = () =>
    begin(async () => {
      if (!lesson) {
        return;
      }

      const { data } = await safeAsync(() =>
        openNextLesson({ classSubjectId, courseId, lessonId: lesson.id }),
      );

      if (data) {
        router.push(getLessonPath(data));
      } else {
        failed();
      }
    });

  function answerCheck(answer: CheckAnswer) {
    change(() => checkLanguageAction({ answer, classSubjectId, courseId }), {
      onDone: (data) => {
        setQuestion(data.question);

        if (!data.question) {
          setChecked(true);
          router.refresh();
        }
      },
    });
  }

  function continueReview(word: Word | null, opener: boolean) {
    if (word) {
      setReview({ choice: null, opener, result: null, word });
      return;
    }

    setReview(null);

    if (opener) {
      start();
    } else {
      router.refresh();
    }
  }

  function showReview(opener: boolean) {
    change(() => reviewWordsAction({ answer: null, classSubjectId, courseId, opener }), {
      onDone: (data) => continueReview(data.question, opener),
    });
  }

  if (review) {
    return (
      <ReviewQuestion
        {...review}
        classSubjectId={classSubjectId}
        courseId={courseId}
        onAnswer={(meaning, result) => setReview({ ...review, choice: meaning, result })}
        continueReview={continueReview}
      />
    );
  }

  if (question) {
    return (
      <StartingQuestion
        language={seen.targetLanguage}
        key={question.id}
        pending={pending}
        question={question}
        answer={answerCheck}
      />
    );
  }

  const shouldCheck = seen.check === "start" && !checked;

  const checkButton = (
    <Button
      variant={shouldCheck ? "default" : "outline"}
      busy={pending}
      onClick={() => answerCheck(null)}
    >
      {shouldCheck ? t("Find where to start") : t("I know some {language}", { language })}
    </Button>
  );

  const play = lesson && (
    <Button onClick={() => (seen.due > 0 ? showReview(true) : start())} busy={opening || pending}>
      {lesson.review ? t("Practice again") : t("Start")}
    </Button>
  );

  return (
    <SchoolCover
      ground="language"
      title={
        shouldCheck
          ? t("Where do you start?")
          : (lesson?.title ?? t("Your first lesson is on its way"))
      }
      line={name}
      picture={lesson?.picture ?? getKindPicture("talk")}
      chip={target > 0 && <PracticeRing minutes={minutes} target={target} />}
      actions={
        shouldCheck ? (
          checkButton
        ) : (
          <>
            {play}
            {seen.due > 0 && (
              <Button variant="outline" busy={pending} onClick={() => showReview(false)}>
                {t("Review words")}
              </Button>
            )}
            {!checked && seen.check === "offer" && checkButton}
          </>
        )
      }
    />
  );
}

function ReviewQuestion({
  classSubjectId,
  courseId,
  opener,
  result,
  choice,
  word,
  onAnswer,
  continueReview,
}: {
  classSubjectId: string;
  courseId: string;
  opener: boolean;
  result: Review | null;
  choice: string | null;
  word: Word;
  onAnswer: (meaning: string, result: Review) => void;
  continueReview: (word: Word | null, opener: boolean) => void;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();

  return (
    <SchoolCover
      picture={getKindPicture("talk")}
      ground="language"
      title={word.text}
      actions={
        <>
          {word.choices.map((meaning) => (
            <Button
              key={meaning}
              className="h-auto min-h-11 whitespace-normal"
              variant={result?.correct === meaning ? "default" : "outline"}
              disabled={Boolean(result) || pending}
              onClick={() =>
                change(
                  () =>
                    reviewWordsAction({
                      answer: { id: word.id, meaning, workId: word.workId },
                      classSubjectId,
                      courseId,
                      opener,
                    }),
                  { onDone: (data) => onAnswer(meaning, data) },
                )
              }
            >
              {meaning}
            </Button>
          ))}
          {result && (
            <>
              <span role="status">{choice === result.correct ? t("Right") : result.correct}</span>
              <Button onClick={() => continueReview(result.question, opener)}>
                {t("Continue")}
              </Button>
            </>
          )}
        </>
      }
    />
  );
}

/** In the ring's own 100 units: heavy enough to read beside a line of words. */
const RING_STROKE = 15;

function PracticeRing({ minutes, target }: { minutes: number; target: number }) {
  const t = useExtracted();

  const amount =
    minutes >= target ? (
      <CheckIcon
        aria-label={t({
          description:
            "[completion-status] Indicates that a learning item, task, or preparation step is finished.",
          id: "studyItemDone",
          message: "Done",
        })}
        className="text-success size-6"
      />
    ) : (
      <span>
        {t({
          description:
            "Beside a ring: how many minutes a student practiced this week, of how many their teacher asked for.",
          message: "{minutes} of {target} min",
          values: { minutes: String(minutes), target: String(target) },
        })}
      </span>
    );

  return (
    <span className="inline-flex items-center gap-2">
      {amount}
      <ProgressRing
        className="size-6"
        share={Math.min(1, minutes / target)}
        strokeWidth={RING_STROKE}
      />
    </span>
  );
}
