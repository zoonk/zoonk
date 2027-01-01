"use client";

import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useChoiceText } from "./test-choices";

type Question = TestPage["questions"][number];

function TallyRow({
  children,
  count,
  isRight,
  most,
}: {
  children: React.ReactNode;
  count: number;
  isRight: boolean;
  most: number;
}) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_1.75rem] items-center gap-x-4 gap-y-1.5 sm:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_1.75rem]">
      <span
        className={cn(
          "flex items-start gap-1.5 text-sm leading-snug wrap-anywhere max-sm:col-span-2",
          isRight && "font-semibold",
        )}
      >
        {children}
      </span>
      <span aria-hidden="true" className="bg-foreground/8 h-2 overflow-hidden rounded-full">
        <span
          className={cn("block h-full rounded-full", isRight ? "bg-success" : "bg-foreground/30")}
          style={{ width: `${(count / most) * 100}%` }}
        />
      </span>
      <span className="text-end font-mono text-sm tabular-nums">{count}</span>
    </li>
  );
}

/** How many of the class chose each answer. The right one says so in words too, never by its color alone. */
export function QuestionTally({ question }: { question: Question }) {
  const t = useExtracted();
  const choiceText = useChoiceText();
  const { blanks, choices, language, of, right } = question;
  // On paper, somebody can fill in two circles and mean both.
  const both = of - blanks - choices.reduce((sum, { count }) => sum + count, 0);
  const most = Math.max(1, blanks, both, ...choices.map(({ count }) => count));

  if (choices.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        {t({
          description: "How many students got a question right, of how many answered.",
          message: "{got, number} of {of, number}",
          values: { got: right, of },
        })}
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {choices.map(({ count, isRight, text }, place) => {
        const words = choiceText({ place, text });

        return (
          <TallyRow count={count} isRight={isRight} key={words} most={most}>
            <span className="min-w-0" lang={language}>
              <ItemLine locale={language} text={words} />
            </span>
            {isRight && (
              <CheckIcon
                aria-label={t("Right")}
                className="text-success mt-0.5 size-4 shrink-0"
                role="img"
              />
            )}
          </TallyRow>
        );
      })}
      {both > 0 && (
        <TallyRow count={both} isRight={false} most={most}>
          <span className="text-muted-foreground">
            {t({
              description: "Students who marked two answers to one question on a paper test.",
              message: "Two answers",
            })}
          </span>
        </TallyRow>
      )}
      {blanks > 0 && (
        <TallyRow count={blanks} isRight={false} most={most}>
          <span className="text-muted-foreground">
            {t({
              description: "[answer-status] A question a student didn't answer.",
              message: "Blank",
            })}
          </span>
        </TallyRow>
      )}
    </ul>
  );
}
