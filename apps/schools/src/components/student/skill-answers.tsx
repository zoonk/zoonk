"use client";

import { showPastDay } from "@/lib/school-clock";
import { type StudentSkillView } from "@zoonk/core/schools/paths/get-paths";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { useTrueFalseLabels } from "@zoonk/learn/questions/use-true-false-labels";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useStopKinds } from "../paths/stop-picture";

type Said = StudentSkillView["answers"][number];

/** One answer: full when it was right, and an empty ring when it wasn't. */
function AnswerDot({ className, isRight }: { className?: string; isRight: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "block size-3 shrink-0 rounded-full forced-color-adjust-none",
        isRight ? "bg-success" : "border-foreground/25 border-2",
        className,
      )}
    />
  );
}

/** What asked it, and when: a practice goes by its day, since its name is the skill's own. */
function useAskedBy(today: string) {
  const t = useExtracted();
  const locale = useAppLocale();
  const kinds = useStopKinds();

  return ({ answeredOn, kind, title }: Said): string =>
    t({
      description: "What asked a question and when, such as “March test, Mar 12”.",
      message: "{work}, {day}",
      values: {
        day: showPastDay({ day: answeredOn, locale, today }),
        work: kind === "practice" ? kinds.practice : title,
      },
    });
}

/** What a student said the last times they were asked about a skill: a dot each, and the same ones in words under them. */
export function SkillAnswers({ answers, today }: { answers: readonly Said[]; today: string }) {
  const t = useExtracted();
  const { answerText } = useTrueFalseLabels("trueFalse");
  const sayAskedBy = useAskedBy(today);

  const went = {
    right: t({
      description: "[answer-status] A question answered right.",
      id: "ownTestRight",
      message: "Right",
    }),
    wrong: t({
      description: "[answer-status] A question answered wrong.",
      id: "ownTestWrong",
      message: "Wrong",
    }),
  };

  const right = answers.filter(({ isRight }) => isRight).length;

  return (
    <>
      <div className="flex flex-col items-center gap-3 py-2 lg:items-start">
        <div aria-hidden="true" className="flex gap-2">
          {answers.map(({ id, isRight }) => (
            <AnswerDot className="size-7 border-3" isRight={isRight} key={id} />
          ))}
        </div>
        <p className="text-muted-foreground text-sm tabular-nums">
          {t({
            description: "How many of a few questions a student got right.",
            message: "{right, number} of {of, number} right",
            values: { of: answers.length, right },
          })}
        </p>
      </div>
      <ol className="divide-border/60 flex flex-col divide-y">
        {answers.map((answer) => (
          <li className="flex gap-3.5 py-4" key={answer.id}>
            <AnswerDot className="mt-1.5" isRight={answer.isRight} />
            <div className="flex min-w-0 flex-col gap-1">
              <p className="leading-6 wrap-anywhere">
                <span className="sr-only">{`${answer.isRight ? went.right : went.wrong}: `}</span>
                <ItemLine text={answer.text} />
              </p>
              <p className="text-muted-foreground text-sm wrap-anywhere">
                <FactSegments
                  facts={[
                    answerText({ answer: answer.said, format: answer.format ?? undefined }),
                    sayAskedBy(answer),
                  ]}
                />
              </p>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
