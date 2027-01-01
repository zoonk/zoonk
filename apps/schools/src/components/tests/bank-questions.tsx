"use client";

import { type QuestionsMaking } from "@zoonk/core/schools/library/questions-making";
import { Button } from "@zoonk/ui/components/button";
import { Toggle } from "@zoonk/ui/components/toggle";
import { useExtracted } from "next-intl";
import { MakeFirstQuestions, MakeMoreQuestions } from "../library/make-questions";
import { getKindPicture } from "../look/kind-stickers";
import { LinesSkeleton } from "./lines-skeleton";
import { QuestionRow } from "./question-row";
import { type useBank } from "./use-bank";

/** The bank's questions on one skill at a time, each a press from its answer. */
export function BankQuestions({
  from: { again, bank, isReading, more, pick },
  renderEmpty,
  renderEnd,
}: {
  from: Pick<ReturnType<typeof useBank>, "again" | "bank" | "isReading" | "more" | "pick">;
  /** In the place of the questions a skill has none of. */
  renderEmpty?: (making: QuestionsMaking) => React.ReactNode;
  /** What can be done with a question, by its id in the bank. */
  renderEnd: (itemId: string) => React.ReactNode;
}) {
  const t = useExtracted();
  const questions = bank?.questions ?? [];
  const skills = bank?.skills ?? [];
  const making = bank?.making;

  return (
    <div className="flex flex-col gap-5">
      {skills.length > 1 && (
        <div aria-label={t("Skills")} className="flex flex-wrap gap-2" role="group">
          {skills.map(({ id, name }) => (
            <Toggle
              className="h-auto min-h-10 py-1.5 text-start whitespace-normal"
              key={id}
              onPressedChange={() => void pick(id)}
              pressed={id === bank?.skillId}
              variant="outline"
            >
              {name}
            </Toggle>
          ))}
        </div>
      )}
      <ul className="divide-border/60 flex flex-col divide-y empty:hidden">
        {questions.map((question) => (
          <QuestionRow end={renderEnd(question.itemId)} key={question.itemId} question={question} />
        ))}
      </ul>
      {making &&
        questions.length === 0 &&
        (renderEmpty?.(making) ?? (
          <MakeFirstQuestions
            key={making.ids.join(" ")}
            making={making}
            onAsked={again}
            picture={getKindPicture("test")}
            title={skills.find(({ id }) => id === bank?.skillId)?.name}
          />
        ))}
      {isReading && questions.length === 0 && <LinesSkeleton className="gap-4 py-3" />}
      {bank?.hasMore && (
        <Button
          busy={isReading}
          className="self-start"
          onClick={() => void more()}
          variant="outline"
        >
          {t("Show more")}
        </Button>
      )}
      {making && questions.length > 0 && !bank.hasMore && (
        <MakeMoreQuestions key={`more:${making.ids.join(" ")}`} making={making} onAsked={again} />
      )}
    </div>
  );
}
