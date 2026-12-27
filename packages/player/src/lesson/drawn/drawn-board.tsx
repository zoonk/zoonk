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
import { useId } from "react";
import { PracticeWorkContext, usePracticeState } from "../../activities/_utils/use-practice-state";
import { NotQuite } from "../../components/not-quite";
import { InteractiveStepLayout } from "../../components/step-layouts";
import { SmallDrawing } from "../../drawings/small-drawing";
import { usePlayerInteractionState } from "../../player-context";
import { type DrawnBoardStep } from "../_utils/drawn-steps";
import { exerciseDraft } from "../_utils/lesson-place";
import { useLessonPlayer, useLessonPlayerConfig } from "../lesson-player-context";
import { type LessonStepViewProps } from "../steps/lesson-step-view-props";
import { useCheckWhenAnswered } from "../use-check-when-answered";
import {
  type BoardProgress,
  boardProgressSchema,
  reopenBoard,
  tapEnding,
} from "./drawn-board-state";
import { DrawnFigure } from "./drawn-figure";
import { DrawnIcon } from "./drawn-icon";
import { DrawnTask } from "./drawn-task";
import { useLessonDrawing } from "./use-lesson-drawing";

/** The more endings, the lower each row, so the question and all of them fit on a phone. */
const ROWS = {
  few: {
    box: { height: 124, width: 188 },
    picture: "h-31 w-47 [@media(height<41rem)]:h-22",
    row: "min-h-35 [@media(height<41rem)]:min-h-26",
  },
  many: {
    box: { height: 74, width: 148 },
    picture: "h-18.5 w-37 [@media(height<41rem)]:h-13",
    row: "min-h-22.5 [@media(height<41rem)]:min-h-17",
  },
  three: {
    box: { height: 96, width: 172 },
    picture: "h-24 w-43 [@media(height<41rem)]:h-17",
    row: "min-h-28 [@media(height<41rem)]:min-h-21",
  },
};

type RowSize = (typeof ROWS)[keyof typeof ROWS];

function getRowSize(endings: number): RowSize {
  if (endings < 3) {
    return ROWS.few;
  }

  return endings === 3 ? ROWS.three : ROWS.many;
}

const NOTHING_TAPPED: BoardProgress = { firstTaps: {}, landed: 0, tried: [] };

type Situation = { groupId: string; icon: string; id: string; text: string };

function getSituations({ drawn, items }: DrawnBoardStep["content"]["fields"]) {
  return drawn.asks.flatMap(({ ask, icon, itemId }) => {
    const item = items.find(({ id }) => id === itemId);
    return item ? [{ ...item, ask, icon }] : [];
  });
}

function LandedSituations({ arrives, landed }: { arrives: boolean; landed: readonly Situation[] }) {
  return (
    <span className="flex items-center -space-x-3">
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
    </span>
  );
}

function getTone({ hasLanded, isTried }: { hasLanded: boolean; isTried: boolean }) {
  if (isTried) {
    return "wrong";
  }

  return hasLanded ? "right" : "idle";
}

function EndingRow({
  arrives,
  children,
  index,
  isOpen,
  isTried,
  label,
  landed,
  onTap,
  size,
  why,
}: {
  arrives: boolean;
  /** Its picture, left out when the pictures don't tell the endings apart. */
  children?: React.ReactNode;
  index: number;
  isOpen: boolean;
  isTried: boolean;
  label: string;
  landed: readonly Situation[];
  onTap: () => void;
  size: RowSize;
  /** Why the tap just made was wrong, said where it was made. */
  why?: string;
}) {
  const shortcut = isOpen && !isTried ? pickKey(index) : null;

  return (
    <button
      aria-disabled={!isOpen || isTried || undefined}
      aria-keyshortcuts={isOpen ? shortcutKeys("pick", index) : undefined}
      className={cn(
        "bg-background press focus-visible:outline-ring/50 flex w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl p-2 text-start outline-none focus-visible:outline-3 focus-visible:outline-solid",
        ANSWER_TONE[getTone({ hasLanded: landed.length > 0, isTried })],
        size.row,
        !children && "px-4",
        arrives && why && "animate-dip",
      )}
      data-slot="drawn-ending"
      onClick={onTap}
      type="button"
    >
      {children && !why && (
        <span
          className={cn(
            "flex max-w-full shrink-0 items-center justify-center overflow-hidden",
            size.picture,
            isTried && "opacity-40",
          )}
        >
          {children}
        </span>
      )}

      <span className="flex min-w-20 flex-1 flex-col items-start gap-1.5">
        <span className="flex w-full items-start justify-between gap-2">
          <span className="text-base leading-tight font-semibold text-balance">
            <LessonRichText text={label} />
          </span>
          {isTried && (
            <XIcon aria-hidden="true" className="text-destructive-text mt-0.5 size-4 shrink-0" />
          )}
          {shortcut && <Kbd className="hidden shrink-0 pointer-fine:inline-flex">{shortcut}</Kbd>}
        </span>
        {why && (
          <span aria-hidden="true" className="text-sm leading-snug">
            <NotQuite reason={why} />
          </span>
        )}
        {landed.length > 0 && <LandedSituations arrives={arrives} landed={landed} />}
      </span>
    </button>
  );
}

function SituationCard({ situation: { icon, text } }: { situation: Situation }) {
  return (
    <span
      className="bg-background flex max-w-full items-center gap-2.5 rounded-xl border py-2 ps-2 pe-3.5 [@media(height<41rem)]:py-1"
      data-slot="drawn-situation"
    >
      <DrawnIcon className="size-10 shrink-0" name={icon} size={40} />
      <span className="min-w-0 text-base leading-snug font-semibold wrap-break-word">
        <LessonRichText text={text} />
      </span>
    </span>
  );
}

/**
 * The lesson's own endings, drawn small, and one new situation at a time to put on one of them. A
 * wrong tap says why and they tap again, so it ends with every situation in its place.
 */
function DrawnBoard({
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

  const [made, setMade] = usePracticeState("board", boardProgressSchema, NOTHING_TAPPED);

  const progress = answer
    ? { ...made, landed: situations.length, tried: [] }
    : reopenBoard(made, situations.length);

  const { landed, tried } = progress;
  const asked = situations[landed];
  const isOpen = asked !== undefined && !isLocked && !result;
  const missed = tried.at(-1);
  const size = endings.every(({ part }) => part) ? getRowSize(endings.length) : ROWS.many;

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

          <div className="flex flex-col gap-2">
            {endings.map(({ groupId, part, place }, index) => {
              const why = missed === groupId ? asked?.why : undefined;
              const isTried = tried.includes(groupId);

              return (
                <EndingRow
                  arrives={arrives}
                  index={index}
                  isOpen={isOpen}
                  isTried={isTried}
                  key={groupId}
                  label={fields.groups.find(({ id }) => id === groupId)?.label ?? ""}
                  landed={situations.slice(0, landed).filter((item) => item.groupId === groupId)}
                  onTap={() => tap(groupId)}
                  size={size}
                  why={why}
                >
                  {part && (
                    <SmallDrawing box={size.box} drawing={drawing} part={part} place={place} />
                  )}
                </EndingRow>
              );
            })}
          </div>

          <p aria-live="polite" className="sr-only">
            {missed && asked?.why}
            {!missed && landed > 0 && asked && (
              <>
                <LessonRichText text={ask} /> <LessonRichText text={asked.text} />
              </>
            )}
          </p>
        </div>
      </DrawnFigure>
    </InteractiveStepLayout>
  );
}

/** Keeps what was tapped with the learner's place, so leaving halfway neither clears a miss nor starts it over. */
export function DrawnBoardView(props: LessonStepViewProps<DrawnBoardStep>) {
  const { actions, state } = useLessonPlayer();
  const { id } = props.step;

  return (
    <PracticeWorkContext
      value={{
        edit: (key, value) => actions.editPractice?.(id, key, value),
        work: exerciseDraft(state, id)?.work,
      }}
    >
      <DrawnBoard {...props} />
    </PracticeWorkContext>
  );
}
