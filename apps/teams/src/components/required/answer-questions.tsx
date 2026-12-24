"use client";

import { useChange } from "@/components/use-change";
import { answerQuestionAction } from "@/lib/actions/finish-actions";
import { type seeQuestionsToMe } from "@zoonk/core/teams/required/questions";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { Textarea } from "@zoonk/ui/components/textarea";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";

type Question = z.output<typeof seeQuestionsToMe.output>["questions"][number];

const MAX_WORDS = 2000;

function OneQuestion({ company, question }: { company: string; question: Question }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { change, pending } = useChange();
  const [words, setWords] = useState("");
  const { answer, answerBy, from, id, title } = question;

  const facts = [
    from ??
      t({
        description: "Over a question whose writer left their name off, on purpose.",
        message: "Somebody who left their name off",
      }),
    title,
    !answer &&
      answerBy &&
      t({
        description: "Over a question: the day whoever asked was told they'd hear back by.",
        message: "answer by {day}",
        values: {
          day: formatIsoDate({ isoDate: answerBy, locale, role: "sentence", today: answerBy }),
        },
      }),
  ];

  return (
    <article className="flex flex-col gap-3">
      <p className="text-muted-foreground text-sm">{facts.filter(Boolean).join(", ")}</p>
      <h2 className="text-lg leading-7 font-medium whitespace-pre-line">{question.words}</h2>
      {answer ? (
        <p className="border-border border-s-2 ps-4 whitespace-pre-line">{answer}</p>
      ) : (
        <form
          className="flex flex-col items-start gap-3"
          onSubmit={(event) => {
            event.preventDefault();

            change(() =>
              answerQuestionAction({ company, input: { answer: words.trim(), questionId: id } }),
            );
          }}
        >
          <Textarea
            aria-label={t({
              description: "A field for the answer to a question.",
              message: "Your answer",
            })}
            maxLength={MAX_WORDS}
            onChange={(event) => setWords(event.target.value)}
            value={words}
          />
          <Button busy={pending} disabled={words.trim() === ""} size="lg" type="submit">
            {t({
              description: "[button] Sends the answer to a question.",
              message: "Send the answer",
            })}
          </Button>
        </form>
      )}
    </article>
  );
}

/** What people asked, the ones waiting first. Only whoever was asked reads them. */
export function AnswerQuestions({
  company,
  questions,
}: {
  company: string;
  questions: readonly Question[];
}) {
  return (
    <div className="flex flex-col gap-12">
      {questions.map((question) => (
        <OneQuestion company={company} key={question.id} question={question} />
      ))}
    </div>
  );
}
