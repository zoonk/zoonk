"use client";

import { useWorkWords } from "@/components/company/work-words";
import { useChange } from "@/components/use-change";
import { answerLawQuestionAction } from "@/lib/actions/required-actions";
import { listRegions } from "@/lib/regions";
import { getLawQuestionKey } from "@zoonk/core/requirements/law-question-key";
import { isWorkplaceFact } from "@zoonk/core/requirements/requirement-contract";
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
import { type Activities, type Question, useQuestionWords } from "./use-question-words";

type Answer = z.input<typeof answerLawQuestion.input>["answer"];

type Asked = { busy: boolean; onAnswer: (answer: Answer) => void };

const GRADES = [1, 2, 3, 4] as const;
const DIGITS = /\D/gu;
const MAX_DIGITS = 7;

function CountAnswer({
  busy,
  label,
  of,
  onAnswer,
}: Asked & Pick<Extract<Question, { kind: "count" }>, "of"> & { label: string }) {
  const t = useExtracted();
  const id = useId();
  const [count, setCount] = useState("");

  return (
    <form
      className="flex gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onAnswer({ count: Number(count), kind: "count", of });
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

function ActivityAnswer({ busy, onAnswer, question }: Asked & { question: Activities }) {
  const t = useExtracted();
  const words = useWorkWords();
  const { about, options } = question;
  const [picked, setPicked] = useState<typeof options>([]);

  const answer = (isUnsure: boolean) =>
    onAnswer({ about, isUnsure, kind: "does", options, picked });

  return (
    <div
      className="flex w-full flex-col items-start gap-4"
      data-unsaved={picked.length > 0 ? "" : undefined}
    >
      <ChoiceChips>
        {options.map((activity) => (
          <ChoiceChip
            key={activity}
            onPressedChange={(isOn) =>
              setPicked(isOn ? [...picked, activity] : picked.filter((one) => one !== activity))
            }
            pressed={picked.includes(activity)}
          >
            {words[activity]}
          </ChoiceChip>
        ))}
      </ChoiceChips>
      {/* The list can be longer than a phone, so what somebody picked never hides that it isn't saved. */}
      <div
        className={cn(
          "flex w-full flex-wrap gap-2",
          picked.length > 0 && "bg-background sticky bottom-(--page-dock) z-10 -mb-3 py-3",
        )}
      >
        <Button busy={busy} onClick={() => answer(false)} size="lg">
          {picked.length > 0
            ? t("Save")
            : t({
                description: "A button. Answers that nobody at a company does anything on a list.",
                message: "Nobody does any of these",
              })}
        </Button>
        <Button disabled={busy} onClick={() => answer(true)} size="lg" variant="ghost">
          {t({
            description:
              "A button under a list of what people at a company may do. Saves what was picked, and says they don't know about the rest.",
            message: "Not sure about the rest",
          })}
        </Button>
      </div>
    </div>
  );
}

type Option = { answer: Answer; name: string };

/** One that's true of a workplace and not of another counts both ways, so "some" is an answer of its own. */
function useOptions(question: Question): Option[] {
  const t = useExtracted();
  const no = t({ description: "[pass-option] Answers a question with yes or no.", message: "No" });

  if (question.kind === "city") {
    const { city } = question;

    return [
      {
        answer: { city, kind: "city", who: "all" },
        name: t({
          description:
            "A button. Answers whether a company's people work in a city: every one of them.",
          message: "All of them",
        }),
      },
      {
        answer: { city, kind: "city", who: "some" },
        name: t({
          description: "A button. Answers whether a company's people work in a city: some of them.",
          message: "Some of them",
        }),
      },
      { answer: { city, kind: "city", who: "none" }, name: no },
    ];
  }

  if (question.kind !== "is") {
    return [];
  }

  const { fact } = question;
  const isPartly = isWorkplaceFact(fact);

  return [
    {
      answer: { fact, is: true, kind: "is" },
      name: isPartly
        ? t({
            description:
              "A button. Answers a question about a company's workplaces with yes, at every one of them.",
            message: "Yes, everywhere",
          })
        : t({ description: "[pass-option] Answers a question with yes or no.", message: "Yes" }),
    },
    ...(isPartly
      ? [
          {
            answer: { fact, is: "some", kind: "is" } as const,
            name: t({
              description:
                "A button. Answers a question about a company's workplaces: yes at some of them, and no at others.",
              message: "In some places",
            }),
          },
        ]
      : []),
    { answer: { fact, is: false, kind: "is" }, name: no },
  ];
}

function PickAnswer({ busy, onAnswer, question }: Asked & { question: Question }) {
  const options = useOptions(question);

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

  return options.map(({ answer, name }) => (
    <Button disabled={busy} key={name} onClick={() => onAnswer(answer)} size="lg" variant="outline">
      {name}
    </Button>
  ));
}

export function LawQuestion({ company, question }: { company: string; question: Question }) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const words = useQuestionWords()(question);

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
        {question.kind === "does" && <ActivityAnswer {...asked} question={question} />}
        {question.kind === "count" && (
          <CountAnswer {...asked} label={words.question} of={question.of} />
        )}
        {question.kind === "region" && (
          <RegionAnswer {...asked} country={question.country} label={words.question} />
        )}
        <PickAnswer {...asked} question={question} />
        {question.kind !== "does" && (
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
