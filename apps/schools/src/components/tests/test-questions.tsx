"use client";

import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { ItemLine, ItemSupport } from "@zoonk/learn/questions/item-text";
import { Button } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { KeyRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { FixKeySheet } from "./fix-key";
import { QuestionTally } from "./question-tally";

type Question = TestPage["questions"][number];

function QuestionRow({
  isTold,
  number,
  onFix,
  question,
}: {
  /** Its teacher said the key is wrong, and its office will put it right for every class. */
  isTold: boolean;
  number: number;
  /** Null for whoever can't, and for one that was fixed. */
  onFix: (() => void) | null;
  question: Question;
}) {
  const t = useExtracted();
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const { fixedAt, found, language, of, right, support, text } = question;

  return (
    <li className="flex flex-col">
      <button
        aria-controls={id}
        aria-expanded={isOpen}
        className="focus-visible:ring-ring/50 flex items-start gap-3 rounded-lg py-3 text-start outline-none focus-visible:ring-[3px]"
        onClick={() => setIsOpen(!isOpen)}
        type="button"
      >
        <span
          aria-hidden="true"
          className="text-muted-foreground w-5 shrink-0 font-mono text-sm leading-6 tabular-nums"
        >
          {number}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="leading-snug wrap-anywhere" lang={language}>
            <ItemLine locale={language} text={text} />
          </span>
          {fixedAt && (
            <span className="text-muted-foreground text-sm">
              {t("Its answer key was wrong. Everyone got the point.")}
            </span>
          )}
          {isTold && (
            <span className="text-muted-foreground text-sm">
              {t("You said its answer key is wrong.")}
            </span>
          )}
          {found && (
            <span className="text-sm">
              {t("Its answer key is wrong. Those grades are closed, so nothing changed yet.")}
            </span>
          )}
        </span>
        <span className="flex h-6 shrink-0 items-center gap-3">
          <span className="sr-only">
            {t({
              description: "How many students got a question right, of how many answered.",
              message: "{got, number} of {of, number}",
              values: { got: right, of },
            })}
          </span>
          <span aria-hidden="true" className="font-mono text-xs tabular-nums">
            {`${right}/${of}`}
          </span>
          <Meter as="span" className="w-14 sm:w-32">
            <MeterFill as="span" className="bg-success" share={of > 0 ? right / of : 0} />
          </Meter>
        </span>
      </button>
      {isOpen && (
        <div className="flex flex-col items-start gap-5 ps-8 pt-1 pb-5" id={id}>
          <ItemSupport {...support} locale={language} />
          <div className="w-full">
            <QuestionTally question={question} />
          </div>
          {onFix && (
            <Button onClick={onFix} variant="outline">
              <KeyRoundIcon aria-hidden="true" data-icon="inline-start" />
              {found
                ? t({
                    description: "[button] Opens the wrong answer key of a question, to mend it.",
                    message: "Correct it",
                  })
                : t("The answer key is wrong")}
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

/** Every question with how many got it. A press shows what each answer got, and mends a key that was wrong. */
export function TestQuestions({
  assignmentId,
  mayChange,
  questions,
  round,
}: Pick<TestPage, "mayChange" | "questions" | "round"> & { assignmentId: string }) {
  const t = useExtracted();
  const [fixing, setFixing] = useState<Question | null>(null);
  const isTold = ({ fixedAt, id }: Question) => !fixedAt && (round?.toldIds.includes(id) ?? false);

  return (
    <PageSection>
      <PageSectionTitle>
        {t({ description: "[question-label] The questions of a test.", message: "Questions" })}
      </PageSectionTitle>
      <ol className="divide-border/60 flex flex-col divide-y">
        {questions.map((question, index) => (
          <QuestionRow
            isTold={isTold(question)}
            key={question.id}
            number={index + 1}
            onFix={
              mayChange && !question.fixedAt && !isTold(question) ? () => setFixing(question) : null
            }
            question={question}
          />
        ))}
      </ol>
      {fixing && (
        <FixKeySheet
          assignmentId={assignmentId}
          isKept={(round?.isKept ?? false) && fixing.found === null}
          onClose={() => setFixing(null)}
          question={fixing}
        />
      )}
    </PageSection>
  );
}
