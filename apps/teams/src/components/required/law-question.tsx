"use client";

import { useWorkQuestion, useWorkWords } from "@/components/company/work-words";
import { useChange } from "@/components/use-change";
import { answerLawQuestionAction } from "@/lib/actions/required-actions";
import { listRegions } from "@/lib/regions";
import { getLawQuestionKey } from "@zoonk/core/requirements/law-question-key";
import { type answerLawQuestion } from "@zoonk/core/teams/required/law-list";
import { ChoiceChip, ChoiceChips } from "@zoonk/learn/_components/choice-chips";
import { Surface } from "@zoonk/learn/_components/surface";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { cn } from "@zoonk/ui/lib/utils";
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

function useQuestionWords(question: Question): { detail?: string; question: string } {
  const t = useExtracted();
  const facts = useFactQuestions();
  const work = useWorkQuestion();

  if (question.kind === "company") {
    return facts[question.fact];
  }

  if (question.kind === "work") {
    return { question: work };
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

  if (question.kind === "region") {
    return {
      question:
        question.country === "GB"
          ? t({
              description:
                "A question to a company in the United Kingdom, whose nations have laws of their own.",
              message: "Which nation do you work in?",
            })
          : t({
              description:
                "A question to a company in the United States or Brazil, whose states have laws of their own.",
              message: "Which state do you work in?",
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

function RegionAnswer({
  busy,
  country,
  label,
  onAnswer,
}: Asked & { country: string; label: string }) {
  const t = useExtracted();
  const [region, setRegion] = useState("");

  return (
    <form
      className="flex w-full max-w-sm gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onAnswer({ kind: "region", region });
      }}
    >
      <NativeSelect
        aria-label={label}
        className="flex-1"
        onChange={(event) => setRegion(event.target.value)}
        value={region}
      >
        <NativeSelectOption value="">{t("Pick one")}</NativeSelectOption>
        {listRegions(country).map(({ code, name }) => (
          <NativeSelectOption key={code} value={code}>
            {name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <Button busy={busy} disabled={region === ""} size="lg" type="submit">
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
    <div
      className="flex w-full flex-col items-start gap-4"
      data-unsaved={work.length > 0 ? "" : undefined}
    >
      <ChoiceChips>
        {options.map((kind) => (
          <ChoiceChip
            key={kind}
            onPressedChange={(isOn) =>
              setWork(isOn ? [...work, kind] : work.filter((other) => other !== kind))
            }
            pressed={work.includes(kind)}
          >
            {words[kind]}
          </ChoiceChip>
        ))}
      </ChoiceChips>
      {/* The list can be longer than a phone, so what somebody picked never hides that it isn't saved. */}
      <div
        className={cn(
          "w-full",
          work.length > 0 && "bg-background sticky bottom-(--page-dock) z-10 -mb-3 py-3",
        )}
      >
        <Button busy={busy} onClick={() => onAnswer({ kind: "work", work })} size="lg">
          {work.length > 0
            ? t("Save")
            : t({
                description: "A button. Answers that a company has nothing on a list.",
                message: "We have none of these",
              })}
        </Button>
      </div>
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
        {is
          ? t({ description: "[pass-option] Answers a question with yes or no.", message: "Yes" })
          : t({ description: "[pass-option] Answers a question with yes or no.", message: "No" })}
      </Button>
    ))
  );
}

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
        {question.kind === "region" && (
          <RegionAnswer {...asked} country={question.country} label={words.question} />
        )}
        <PickAnswer {...asked} question={question} />
        {question.kind !== "work" && (
          <Button
            disabled={pending}
            onClick={() => answer({ key: getLawQuestionKey(question), kind: "skipped" })}
            size="lg"
            variant="ghost"
          >
            {question.kind === "region"
              ? t({
                  description: "A button. Answers which state or nation a company works in.",
                  message: "More than one",
                })
              : t({
                  description: "A button. Answers a question about the company with not knowing.",
                  message: "I don’t know",
                })}
          </Button>
        )}
      </div>
    </Surface>
  );
}
