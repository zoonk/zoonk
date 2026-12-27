"use client";

import { useAnswerFeel } from "@zoonk/learn/_components/answer-feel";
import { ANSWER_TONE } from "@zoonk/learn/_components/answer-tone";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { Kbd } from "@zoonk/ui/components/kbd";
import { useNumberKeys } from "@zoonk/ui/hooks/use-keyboard";
import { pickKey, shortcutKeys } from "@zoonk/ui/lib/shortcuts";
import { playSound } from "@zoonk/ui/lib/sounds";
import { cn } from "@zoonk/ui/lib/utils";
import { XIcon } from "lucide-react";
import { useId, useState } from "react";
import { MissNote } from "../../activities/_components/miss-note";
import { InteractiveStepLayout } from "../../components/step-layouts";
import { SmallDrawing } from "../../drawings/small-drawing";
import { usePlayerInteractionState } from "../../player-context";
import { type DrawnBoardStep } from "../_utils/drawn-steps";
import { useLessonPlayerConfig } from "../lesson-player-context";
import { type LessonStepViewProps } from "../steps/lesson-step-view-props";
import { useCheckWhenAnswered } from "../use-check-when-answered";
import { type BoardProgress, tapEnding } from "./drawn-board-state";
import { DrawnFigure } from "./drawn-figure";
import { DrawnIcon } from "./drawn-icon";
import { DrawnTask } from "./drawn-task";
import { useLessonDrawing } from "./use-lesson-drawing";

/** Past three, the endings take two rows, each with its landing place beside its name. */
const ONE_ROW = 3;

type Situation = { groupId: string; icon: string; id: string; text: string };

function getSituations({ drawn, items }: DrawnBoardStep["content"]["fields"]) {
  return drawn.asks.flatMap(({ ask, icon, itemId }) => {
    const item = items.find(({ id }) => id === itemId);
    return item ? [{ ...item, ask, icon }] : [];
  });
}

function LandedSituations({
  arrives,
  isOpen,
  landed,
  shortcut,
}: {
  arrives: boolean;
  isOpen: boolean;
  landed: readonly Situation[];
  /** The key that taps the ending, while it does. */
  shortcut?: string | null;
}) {
  return (
    <span className="flex min-h-9 shrink-0 items-center justify-center -space-x-3 [@media(height<41rem)]:min-h-7">
      {landed.map(({ icon, id, text }) => (
        <span
          className={cn(
            "bg-background ring-success flex size-9 items-center justify-center rounded-full ring-[1.5px] ring-inset [@media(height<41rem)]:size-7",
            arrives && "animate-settle",
          )}
          key={id}
        >
          <DrawnIcon className="size-6 [@media(height<41rem)]:size-5" name={icon} size={24} />
          <span className="sr-only">{text}</span>
        </span>
      ))}
      {isOpen && (
        <span
          aria-hidden="true"
          className={cn(
            "flex items-center justify-center",
            landed.length === 0
              ? "border-input size-9 rounded-full border-2 border-dashed [@media(height<41rem)]:size-7"
              : "ms-4 not-pointer-fine:hidden",
          )}
        >
          {shortcut && <Kbd className="hidden pointer-fine:inline-flex">{shortcut}</Kbd>}
        </span>
      )}
    </span>
  );
}

function EndingTile({
  arrives,
  children,
  index,
  isMissed,
  isOneRow,
  isOpen,
  isTried,
  label,
  landed,
  onTap,
}: {
  arrives: boolean;
  children: React.ReactNode;
  index: number;
  /** The wrong tap just made. */
  isMissed: boolean;
  isOneRow: boolean;
  isOpen: boolean;
  isTried: boolean;
  label: string;
  landed: readonly Situation[];
  onTap: () => void;
}) {
  const tone = isTried ? "wrong" : "idle";

  return (
    <button
      aria-disabled={!isOpen || isTried || undefined}
      aria-keyshortcuts={isOpen ? shortcutKeys("pick", index) : undefined}
      className={cn(
        "bg-background press focus-visible:outline-ring/50 relative flex min-w-0 flex-col items-center gap-1.5 rounded-xl px-1.5 py-2 outline-none focus-visible:outline-3 focus-visible:outline-solid",
        ANSWER_TONE[landed.length > 0 ? "right" : tone],
        arrives && isMissed && "animate-dip",
      )}
      data-slot="drawn-ending"
      onClick={onTap}
      type="button"
    >
      <span
        className={cn(
          "flex w-full items-center justify-center overflow-hidden",
          isOneRow ? "h-19 [@media(height<41rem)]:h-14" : "h-15 [@media(height<41rem)]:h-11",
          isTried && "opacity-40",
        )}
      >
        {children}
      </span>

      <span
        className={cn(
          "flex w-full items-center justify-between",
          isOneRow ? "flex-1 flex-col gap-1.5" : "flex-wrap gap-1 ps-1.5 text-start",
        )}
      >
        <span
          className={cn(
            "min-w-min text-sm leading-tight font-semibold text-balance",
            !isOneRow && "flex-1 basis-0",
          )}
        >
          <LessonRichText text={label} />
        </span>
        <LandedSituations
          arrives={arrives}
          isOpen={isOpen}
          landed={landed}
          shortcut={isTried ? null : pickKey(index)}
        />
      </span>

      {isTried && (
        <span className="bg-background text-destructive-text absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full">
          <XIcon aria-hidden="true" className="size-4" />
        </span>
      )}
    </button>
  );
}

function SituationCard({ situation: { icon, text } }: { situation: Situation }) {
  return (
    <span
      className="bg-background flex items-center gap-2.5 rounded-xl border py-2 ps-2 pe-3.5 [@media(height<41rem)]:py-1"
      data-slot="drawn-situation"
    >
      <DrawnIcon className="size-10" name={icon} size={40} />
      <span className="text-base leading-snug font-semibold">
        <LessonRichText text={text} />
      </span>
    </span>
  );
}

/**
 * The lesson's own endings, drawn small, and one new situation at a time to put on one of them. A
 * wrong tap says why and they tap again, so it ends with every situation in its place.
 */
export function DrawnBoardView({
  answer,
  isLocked,
  onAnswer,
  result,
  step,
}: LessonStepViewProps<DrawnBoardStep>) {
  const labelId = useId();
  const drawing = useLessonDrawing();
  const { arrives } = useAnswerFeel();
  const { soundsEnabled } = useLessonPlayerConfig();
  const interaction = usePlayerInteractionState();
  const checkWhenAnswered = useCheckWhenAnswered(answer !== undefined);

  const { fields, prompt } = step.content;
  const { endings } = fields.drawn;
  const situations = getSituations(fields);

  const [made, setMade] = useState<BoardProgress>({ firstTaps: {}, landed: 0, tried: [] });
  const progress = answer ? { ...made, landed: situations.length, tried: [] } : made;

  const { landed, tried } = progress;
  const asked = situations[landed];
  const isOpen = asked !== undefined && !isLocked && !result;
  const missed = tried.at(-1);
  const isOneRow = endings.length <= ONE_ROW;

  const tap = (groupId: string) => {
    if (!isOpen || tried.includes(groupId)) {
      return;
    }

    const next = tapEnding({ groupId, progress, situation: asked });
    const isRight = next.landed > landed;
    setMade(next);
    playSound(isRight ? "right" : "select", { silent: !soundsEnabled });

    if (next.landed === situations.length) {
      checkWhenAnswered();
      onAnswer({ answer: { kind: "assignment", pairs: next.firstTaps }, kind: "activity" });
    }
  };

  useNumberKeys({
    count: endings.length,
    enabled: isOpen && interaction !== "paused",
    onPick: (index) => tap(endings[index]?.groupId ?? ""),
  });

  // The last one stays with its question once everything is in place.
  const shown = asked ?? situations.at(-1);
  const ask = shown?.ask ?? prompt;
  const isSaidByAsk = situations.some((situation) => situation.ask === prompt);

  return (
    <InteractiveStepLayout className="gap-5 [@media(height<41rem)]:gap-3">
      <DrawnTask ask={ask} id={labelId} text={isSaidByAsk ? undefined : prompt} />

      <DrawnFigure labelId={labelId}>
        <div
          className="mx-auto flex w-full max-w-90 flex-col gap-3 select-none [@media(height<41rem)]:gap-1.5"
          data-slot="drawn-board"
        >
          <div className="flex min-h-14 items-center justify-center [@media(height<41rem)]:min-h-12">
            {shown && <SituationCard key={shown.id} situation={shown} />}
          </div>

          <div
            className={cn("grid gap-2", endings.length === ONE_ROW ? "grid-cols-3" : "grid-cols-2")}
          >
            {endings.map(({ groupId, part, place }, index) => {
              const here = situations.slice(0, landed).filter((item) => item.groupId === groupId);
              const isTried = tried.includes(groupId);

              return (
                <EndingTile
                  arrives={arrives}
                  index={index}
                  isMissed={missed === groupId}
                  isOneRow={isOneRow}
                  isOpen={isOpen}
                  isTried={isTried}
                  key={groupId}
                  label={fields.groups.find(({ id }) => id === groupId)?.label ?? ""}
                  landed={here}
                  onTap={() => tap(groupId)}
                >
                  <SmallDrawing drawing={drawing} part={part} place={place} />
                </EndingTile>
              );
            })}
          </div>

          <div aria-live="polite" className="empty:hidden">
            {missed && asked && <MissNote explanation={asked.why} key={missed} />}
          </div>
        </div>
      </DrawnFigure>
    </InteractiveStepLayout>
  );
}
