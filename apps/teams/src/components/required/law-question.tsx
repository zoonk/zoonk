"use client";

import { useWorkWords } from "@/components/company/work-words";
import { useChange } from "@/components/use-change";
import { answerLawQuestionAction } from "@/lib/actions/required-actions";
import { type answerLawQuestion } from "@zoonk/core/teams/required/law-list";
import { Surface } from "@zoonk/learn/_components/surface";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { Toggle } from "@zoonk/ui/components/toggle";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type z } from "zod";
import { useFactQuestions } from "./question-words";

type Question = NonNullable<z.output<typeof answerLawQuestion.output>["question"]>;
type Answer = z.input<typeof answerLawQuestion.input>["answer"];

type Asked = { busy: boolean; onAnswer: (answer: Answer) => void };

const GRADES = [1, 2, 3, 4] as const;
const DIGITS = /\D/gu;
const MAX_DIGITS = 7;

/** The same name the answer that nobody knows is kept by. */
function getKey(question: Question): string {
  if (question.kind === "company") {
    return `company:${question.fact}`;
  }

  return question.kind === "people" ? `people:${question.at}` : question.kind;
}

function useQuestionWords(question: Question): { detail?: string; question: string } {
  const t = useExtracted();
  const facts = useFactQuestions();

  if (question.kind === "company") {
    return facts[question.fact];
  }

  if (question.kind === "work") {
    return {
      question: t({
        description: "A question to a company, over a list such as shops, machines and forklifts.",
        message: "Which of these do you have?",
      }),
    };
  }

  if (question.kind === "riskGrade") {
    return {
      detail: t({
        description:
          "Under a question to a company in Brazil about its grade of risk under the rule NR-4. The CNAE is the code of what a company does, on its CNPJ card.",
        message: "It’s from 1 to 4 and comes from your CNAE. Your accountant knows it.",
      }),
      question: t({
        description: "A question to a company in Brazil about its grade of risk under NR-4.",
        message: "What’s your grade of risk?",
      }),
    };
  }

  const people: Record<typeof question.at, string> = {
    company: t("How many people work there?"),
    region: t({
      description: "A question to a company, about its people in its own state alone.",
      message: "How many of your people work in your state?",
    }),
    workplace: t({
      description: "A question to a company with one or more places of work.",
      message: "How many people work in your biggest workplace?",
    }),
  };

  return { question: people[question.at] };
}

function PeopleAnswer({
  at,
  busy,
  label,
  onAnswer,
}: Asked & { at: Extract<Question, { kind: "people" }>["at"]; label: string }) {
  const t = useExtracted();
  const id = useId();
  const [count, setCount] = useState("");

  return (
    <form
      className="flex gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onAnswer({ at, count: Number(count), kind: "people" });
      }}
    >
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <Input
        className="w-28"
        id={id}
        inputMode="numeric"
        maxLength={MAX_DIGITS}
        onChange={(event) => setCount(event.target.value.replaceAll(DIGITS, ""))}
        value={count}
      />
      <Button busy={busy} disabled={count === ""} size="lg" type="submit">
        {t("Save")}
      </Button>
    </form>
  );
}

function WorkAnswer({
  busy,
  onAnswer,
  options,
}: Asked & Pick<Extract<Question, { kind: "work" }>, "options">) {
  const t = useExtracted();
  const words = useWorkWords();
  const [work, setWork] = useState<typeof options>([]);

  return (
    <div className="flex flex-col items-start gap-4">
      <div className="flex flex-wrap gap-2">
        {options.map((kind) => (
          <Toggle
            key={kind}
            onPressedChange={(isOn) =>
              setWork(isOn ? [...work, kind] : work.filter((other) => other !== kind))
            }
            pressed={work.includes(kind)}
            variant="outline"
          >
            {words[kind]}
          </Toggle>
        ))}
      </div>
      <Button busy={busy} onClick={() => onAnswer({ kind: "work", work })} size="lg">
        {work.length > 0
          ? t("Save")
          : t({
              description: "[button] Answers that a company has nothing on a list.",
              message: "We have none of these",
            })}
      </Button>
    </div>
  );
}

function PickAnswer({ busy, onAnswer, question }: Asked & { question: Question }) {
  const t = useExtracted();

  if (question.kind === "riskGrade") {
    return GRADES.map((grade) => (
      <Button
        disabled={busy}
        key={grade}
        onClick={() => onAnswer({ grade, kind: "riskGrade" })}
        size="lg"
        variant="outline"
      >
        {grade}
      </Button>
    ));
  }

  return (
    question.kind === "company" &&
    [true, false].map((is) => (
      <Button
        disabled={busy}
        key={String(is)}
        onClick={() => onAnswer({ fact: question.fact, is, kind: "company" })}
        size="lg"
        variant="outline"
      >
        {is ? t("Yes") : t("No")}
      </Button>
    ))
  );
}

/** The one answer that would change the list, in the words of whoever works there. */
export function LawQuestion({ company, question }: { company: string; question: Question }) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const words = useQuestionWords(question);

  const answer = (said: Answer) =>
    change(() => answerLawQuestionAction({ company, input: { answer: said } }));

  const asked = { busy: pending, onAnswer: answer };

  return (
    <Surface className="flex flex-col gap-5 rounded-2xl p-5 sm:p-6">
      <div className="flex max-w-prose flex-col gap-1">
        <h2 className="text-lg font-semibold tracking-[-0.01em] text-balance">{words.question}</h2>
        {words.detail && <p className="text-muted-foreground text-sm">{words.detail}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {question.kind === "work" && <WorkAnswer {...asked} options={question.options} />}
        {question.kind === "people" && (
          <PeopleAnswer {...asked} at={question.at} label={words.question} />
        )}
        <PickAnswer {...asked} question={question} />
        {question.kind !== "work" && (
          <Button
            disabled={pending}
            onClick={() => answer({ key: getKey(question), kind: "skipped" })}
            size="lg"
            variant="ghost"
          >
            {t({
              description: "[button] Answers a question about the company with not knowing.",
              message: "I don’t know",
            })}
          </Button>
        )}
      </div>
    </Surface>
  );
}
