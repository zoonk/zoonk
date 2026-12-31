"use client";
import { SchoolCover } from "@/components/look/school-cover";
import { openNextLesson } from "@/lib/lesson/student-lesson-requests";
import { getLessonPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import {
  type checkLanguageStart,
  type seeMyLanguage,
} from "@zoonk/core/schools/language/placement";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { type z } from "zod";
import { checkLanguageAction } from "./actions";
import { StartingQuestion } from "./starting-question";

type Question = z.output<typeof checkLanguageStart.output>["question"];
export type CheckAnswer = z.input<typeof checkLanguageStart.input>["answer"];

export function StudentLesson({
  classSubjectId,
  courseId,
  language,
  seen,
}: {
  classSubjectId: string;
  courseId: string;
  language: string;
  seen: z.output<typeof seeMyLanguage.output>;
}) {
  const t = useExtracted();
  const router = useRouter();
  const failed = useChangeSaveFailed();
  const [opening, begin] = useTransition();
  const { change, pending } = useChange();
  const [question, setQuestion] = useState<Question>(null);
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
    <Button onClick={start} busy={opening}>
      {lesson.review ? t("Practice again") : t("Start")}
    </Button>
  );

  const amount =
    minutes >= target ? (
      <CheckIcon aria-label={t("Done")} className="text-success size-6" />
    ) : (
      <span>{t("{minutes} min", { minutes: String(minutes) })}</span>
    );

  return (
    <SchoolCover
      ground="language"
      tag={language}
      title={
        shouldCheck
          ? t("Where do you start?")
          : (lesson?.title ?? t("Your first lesson is on its way"))
      }
      picture={lesson?.picture ?? null}
      chip={
        target > 0 && (
          <span className="inline-flex items-center gap-2">
            {amount}
            <progress
              className="accent-success h-2 w-16"
              value={Math.min(minutes, target)}
              max={target}
              aria-label={t("This week")}
            />
          </span>
        )
      }
      actions={
        shouldCheck ? (
          checkButton
        ) : (
          <>
            {play}
            {!checked && seen.check === "offer" && checkButton}
          </>
        )
      }
    />
  );
}
