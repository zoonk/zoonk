"use client";

import { type shownWordsSchema } from "@zoonk/core/practice/show-practice";
import { LearnerBubble } from "@zoonk/ui/components/message";
import { cn } from "@zoonk/ui/lib/utils";
import { type z } from "zod";
import { OtherWords } from "./practice-parts";

type Words = z.output<typeof shownWordsSchema>;

/** What was said in one, with a line picked out and what its reader said beside it. */
export function ShownWords({
  answer,
  answerLine,
  lines,
  onPick,
}: Pick<Words, "lines"> & {
  answer?: React.ReactNode;
  answerLine: number | null;
  /** Picks the person's line an answer goes beside. */
  onPick?: (line: number) => void;
}) {
  return (
    <div className="max-w-column flex flex-col gap-4">
      {lines.map(({ side, words }, index) => {
        const isPicked = index === answerLine;

        return (
          // oxlint-disable-next-line react/no-array-index-key -- The lines of a copy never move.
          <div className="flex flex-col gap-3" key={index}>
            {side === "other" && <OtherWords words={words} />}
            {side === "person" && !onPick && (
              <LearnerBubble className={cn(isPicked && "ring-success ring-2")}>
                {words || "…"}
              </LearnerBubble>
            )}
            {side === "person" && onPick && (
              <button
                aria-pressed={isPicked}
                className="hit-area relative flex max-w-[80%] flex-col self-end rounded-xl text-left outline-none focus-visible:ring-[3px]"
                onClick={() => onPick(index)}
                type="button"
              >
                <LearnerBubble className={cn("max-w-full", isPicked && "ring-success ring-2")}>
                  {words || "…"}
                </LearnerBubble>
              </button>
            )}
            {isPicked && answer}
          </div>
        );
      })}
    </div>
  );
}
