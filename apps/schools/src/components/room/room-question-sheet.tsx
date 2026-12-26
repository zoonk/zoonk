"use client";

import { type RoomQuestion } from "@/lib/room/room-run";
import { ItemLine, ItemStem, ItemSupport } from "@zoonk/learn/questions/item-text";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { CountPicker } from "./count-picker";
import { useChoices } from "./use-choices";

function ChoiceBar({ count, isRight, most }: { count: number; isRight: boolean; most: number }) {
  return (
    <span className="flex items-center gap-3">
      <span className="bg-surface-3 h-2 flex-1 overflow-hidden rounded-full">
        <span
          className={cn("block h-full rounded-full", isRight ? "bg-success" : "bg-foreground/40")}
          style={{ width: `${(count / Math.max(most, 1)) * 100}%` }}
        />
      </span>
      <span className="w-6 text-end text-sm font-medium tabular-nums">{count}</span>
    </span>
  );
}

/**
 * One question on the teacher's phone, in the words to write on a chalkboard or read out. `hands` counts
 * them by choice, and `answer` is what the room said once it's shown.
 */
export function RoomQuestionSheet({
  answer,
  hands,
  question,
}: {
  answer?: { bars: readonly number[] | null } | null;
  hands: {
    counts: readonly (number | null)[];
    most: number;
    onCount: (counted: { count: number; place: number }) => void;
  } | null;
  question: RoomQuestion;
}) {
  const t = useExtracted();
  const choices = useChoices(question);
  const { context, image, language, question: stem, reason, right, visual } = question;
  const most = Math.max(0, ...(answer?.bars ?? []));

  return (
    <div className="flex flex-col gap-6" data-slot="room-question" dir="auto" lang={language}>
      <div className="flex flex-col gap-3">
        <ItemSupport context={context} image={image} locale={language} visual={visual} />
        <div className="text-2xl leading-tight font-semibold tracking-tight text-pretty">
          <ItemStem heading="h1" locale={language} text={stem} />
        </div>
      </div>
      <ol className="flex flex-col gap-2">
        {choices.map((choice, index) => {
          const isRight = Boolean(answer) && index === right;

          return (
            <li
              className={cn(
                "bg-muted/60 flex flex-col gap-2 rounded-xl px-4 py-3",
                answer && !isRight && "opacity-70",
                isRight && "bg-success/12 ring-success ring-2",
              )}
              key={choice.letter}
            >
              <span className="flex min-h-8 items-center gap-4">
                <span className="text-muted-foreground w-4 text-lg font-semibold">
                  {choice.letter}
                </span>
                <span className="min-w-0 flex-1 text-lg leading-snug font-medium wrap-anywhere">
                  <ItemLine locale={language} text={choice.text} />
                </span>
                {isRight && (
                  <CheckIcon aria-label={t("Right")} className="text-success size-5" role="img" />
                )}
                {!answer && hands && (
                  <CountPicker
                    count={hands.counts[index] ?? null}
                    label={t("How many hands for {letter}?", { letter: choice.letter })}
                    most={hands.most}
                    onPick={(count) => hands.onCount({ count, place: index })}
                  />
                )}
              </span>
              {answer?.bars && (
                <ChoiceBar count={answer.bars[index] ?? 0} isRight={isRight} most={most} />
              )}
            </li>
          );
        })}
      </ol>
      {answer && reason && <p className="text-muted-foreground text-base text-pretty">{reason}</p>}
    </div>
  );
}
