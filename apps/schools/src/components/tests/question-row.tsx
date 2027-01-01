"use client";

import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { ItemLine, ItemSupport } from "@zoonk/learn/questions/item-text";
import { cn } from "@zoonk/ui/lib/utils";
import { useId, useState } from "react";
import { TestChoices } from "./test-choices";

type Question = Pick<TestPage["questions"][number], "language" | "support" | "text"> & {
  choices: readonly { isRight: boolean; text: string | null }[];
};

/** One question in a list. A press on it shows its answers, the right one marked. */
export function QuestionRow({
  detail,
  end,
  inside,
  number,
  question: { choices, language, support, text },
}: {
  /** What it asks for, where the list has several. */
  detail?: React.ReactNode;
  /** What can be done with it. */
  end: React.ReactNode;
  /** What else can be done, under its answers. */
  inside?: React.ReactNode;
  /** Its place in a test. */
  number?: number;
  question: Question;
}) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const hasMore = choices.length > 0 || support.context !== null || Boolean(inside);

  const words = (
    <span className="flex min-w-0 flex-1 flex-col gap-x-6 gap-y-0.5 sm:flex-row sm:justify-between">
      <span
        className={cn("leading-6 text-balance wrap-anywhere", isOpen && "font-medium")}
        lang={language}
      >
        <ItemLine locale={language} text={text} />
      </span>
      {detail && (
        <span className="text-muted-foreground text-sm leading-6 text-balance empty:hidden sm:max-w-48 sm:shrink-0 sm:text-end">
          {detail}
        </span>
      )}
    </span>
  );

  return (
    <li className="flex flex-col">
      <div className="flex items-start gap-1">
        {number !== undefined && (
          <span
            aria-hidden="true"
            className="text-muted-foreground w-8 shrink-0 pt-3 font-mono text-sm leading-6 tabular-nums"
          >
            {number}
          </span>
        )}
        {hasMore ? (
          <button
            aria-controls={id}
            aria-expanded={isOpen}
            className="focus-visible:ring-ring/50 flex min-w-0 flex-1 rounded-lg py-3 text-start outline-none focus-visible:ring-[3px]"
            onClick={() => setIsOpen(!isOpen)}
            type="button"
          >
            {words}
          </button>
        ) : (
          <span className="flex min-w-0 flex-1 py-3">{words}</span>
        )}
        <span className="pt-1.5">{end}</span>
      </div>
      {isOpen && (
        <div
          className={
            number === undefined ? "flex flex-col gap-4 pb-5" : "flex flex-col gap-4 ps-9 pb-5"
          }
          id={id}
        >
          <ItemSupport {...support} locale={language} />
          <TestChoices choices={choices} language={language} />
          {inside}
        </div>
      )}
    </li>
  );
}
