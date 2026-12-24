"use client";

import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useChoiceText } from "./test-choices";

type Question = TestPage["questions"][number];

/** How many of the class chose each answer. The right one says so in words too, never by its color alone. */
export function QuestionTally({ question }: { question: Question }) {
  const t = useExtracted();
  const choiceText = useChoiceText();
  const { choices, language, of, right } = question;
  const most = Math.max(1, ...choices.map(({ count }) => count));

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
          <li
            className="grid grid-cols-[minmax(0,1fr)_1.75rem] items-center gap-x-4 gap-y-1.5 sm:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_1.75rem]"
            key={words}
          >
            <span
              className={cn(
                "flex items-start gap-1.5 text-sm leading-snug wrap-anywhere max-sm:col-span-2",
                isRight && "font-semibold",
              )}
              lang={language}
            >
              <span className="min-w-0">
                <ItemLine locale={language} text={words} />
              </span>
              {isRight && (
                <CheckIcon
                  aria-label={t("Right")}
                  className="text-success mt-0.5 size-4 shrink-0"
                  role="img"
                />
              )}
            </span>
            <span aria-hidden="true" className="bg-foreground/8 h-2 overflow-hidden rounded-full">
              <span
                className={cn(
                  "block h-full rounded-full",
                  isRight ? "bg-success" : "bg-foreground/30",
                )}
                style={{ width: `${(count / most) * 100}%` }}
              />
            </span>
            <span className="text-end font-mono text-sm tabular-nums">{count}</span>
          </li>
        );
      })}
    </ul>
  );
}
