"use client";

import { PracticeFace } from "@/components/look/practice-face";
import { type shownWordsSchema } from "@zoonk/core/practice/show-practice";
import { cn } from "@zoonk/ui/lib/utils";
import { getFirstName } from "@zoonk/utils/first-name";
import { type z } from "zod";
import { ENDED } from "./how-ended";
import { TheirWords, YourWords } from "./practice-parts";

type Words = z.output<typeof shownWordsSchema>;

const FACE = 92;

/** A practice somebody showed: who it was with, as they left, and every line. */
export function ShownWords({
  answer,
  answerLine,
  onPick,
  words: { how, lines, person },
}: {
  /** Under the line it's about. */
  answer?: React.ReactNode;
  answerLine: number | null;
  onPick?: (line: number) => void;
  words: Pick<Words, "how" | "lines" | "person">;
}) {
  return (
    <div className="max-w-column mx-auto flex w-full flex-col gap-2.5">
      <div className="flex flex-col items-center gap-2 pb-4">
        <PracticeFace mood={ENDED[how]} person={person} size={FACE} />
        <p className="text-sm font-semibold">{getFirstName(person.name)}</p>
      </div>
      {lines.map(({ side, words }, index) => {
        const isPicked = index === answerLine;

        const said = (
          <YourWords
            className={cn(
              onPick && "max-w-full",
              isPicked && "ring-foreground ring-offset-background ring-2 ring-offset-2",
            )}
          >
            {words || "…"}
          </YourWords>
        );

        return (
          // oxlint-disable-next-line react/no-array-index-key -- The lines of a copy never move.
          <div className="flex flex-col gap-3" key={index}>
            {side === "other" && <TheirWords words={words} />}
            {side === "person" && !onPick && said}
            {side === "person" && onPick && (
              <button
                aria-pressed={isPicked}
                className="hit-area relative flex max-w-[80%] flex-col self-end rounded-2xl text-start outline-none focus-visible:ring-[3px]"
                onClick={() => onPick(index)}
                type="button"
              >
                {said}
              </button>
            )}
            {isPicked && answer}
          </div>
        );
      })}
    </div>
  );
}
