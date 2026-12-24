"use client";

import { AnswerBox } from "@/components/notes/answer-box";
import { TheirWords } from "@/components/notes/their-words";
import { useChange } from "@/components/use-change";
import { answerQuestionAction } from "@/lib/actions/finish-actions";
import { type seeQuestionsToMe } from "@zoonk/core/teams/required/questions";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { type z } from "zod";

type Question = z.output<typeof seeQuestionsToMe.output>["questions"][number];

function OneQuestion({ question }: { question: Question }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { answer, answerBy, from, title, words } = question;

  const facts = [
    from ?? t({ description: "Whoever wrote this left their name off.", message: "No name" }),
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
      <h2 className="text-lg leading-7 font-medium whitespace-pre-line">
        <TheirWords>{words}</TheirWords>
      </h2>
      {answer && <p className="border-border border-s-2 ps-4 whitespace-pre-line">{answer}</p>}
    </article>
  );
}

/** The one to answer now, and the rest under it. */
function AnswerNow({
  children,
  company,
  question,
}: {
  children: React.ReactNode;
  company: string;
  question: Question;
}) {
  const { change, pending } = useChange();
  const { from, id } = question;

  return (
    <>
      <OneQuestion question={question} />
      <AnswerBox
        busy={pending}
        from={from}
        onSend={(answer) =>
          change(() => answerQuestionAction({ company, input: { answer, questionId: id } }))
        }
      >
        {children}
      </AnswerBox>
    </>
  );
}

/** What people asked, the ones waiting first and one of them to answer at a time. Only whoever was asked reads them. */
export function AnswerQuestions({
  company,
  questions,
}: {
  company: string;
  questions: readonly Question[];
}) {
  const first = questions.find(({ answer }) => !answer);

  const others = questions
    .filter((question) => question !== first)
    .map((question) => <OneQuestion key={question.id} question={question} />);

  return first ? (
    <AnswerNow company={company} key={first.id} question={first}>
      {others}
    </AnswerNow>
  ) : (
    others
  );
}
