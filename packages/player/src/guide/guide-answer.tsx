"use client";

import { type GuideMove } from "@zoonk/core/library/activities/guide/guide-contract";
import { QuestionTitle } from "@zoonk/learn/_components/question-title";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { focusOnPointer, putAwayOnScreenKeyboard } from "@zoonk/learn/questions/answer-field";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { Button } from "@zoonk/ui/components/button";
import { useNumberKeys } from "@zoonk/ui/hooks/use-keyboard";
import { cn } from "@zoonk/ui/lib/utils";
import { parseLocalizedNumber } from "@zoonk/utils/localized-number";
import { CheckIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef } from "react";
import { usePlayerInteractionState } from "../player-context";
import { NUDGE_CLASS } from "./blocks/guide-block";
import { exactDigits } from "./given-answer";
import { type GuidePlay } from "./use-guide";

type MoveOf<TKind extends GuideMove["kind"]> = Extract<GuideMove, { kind: TKind }>;

type AnswerProps<TKind extends GuideMove["kind"]> = {
  isNudged: boolean;
  move: MoveOf<TKind>;
  play: GuidePlay;
};

const OPTION_CLASS =
  "min-h-13 px-3.5 text-base leading-snug font-semibold whitespace-normal wrap-break-word h-auto py-2.5";

/** An answer stays solid while it can be pressed. Pressed, it takes its verdict and the rest step back. */
const CHOICE_CLASS = {
  idle: "bg-transparent disabled:opacity-50",
  open: "",
  right:
    "border-success ring-success bg-success/9 text-foreground ring-1 ring-inset disabled:opacity-100",
  struck:
    "border-destructive/60 text-destructive-text bg-transparent line-through decoration-2 disabled:opacity-100",
} as const;

const CHOICE_MARK = {
  idle: null,
  open: null,
  right: <CheckIcon aria-hidden="true" className="text-success" />,
  struck: null,
};

/** Past these, answers side by side break into columns of single words. */
const SHORT_ANSWER = { few: 6, pair: 16 };

/** A line through a sign or a letter makes it another one, so up to this long it gets a cross. */
const CROSSED_LENGTH = 3;

type Choice = { id: string; text: string };

function Choices({
  choices,
  inRow,
  isCode,
  isNudged,
  play,
  usesUp = false,
}: {
  choices: readonly Choice[];
  /** How each choice takes its share of a row. None puts one under another. */
  inRow: string | null;
  isCode: boolean;
  isNudged: boolean;
  play: GuidePlay;
  /** A piece that's been put in place leaves the ones still to place. */
  usesUp?: boolean;
}) {
  const interaction = usePlayerInteractionState();
  const { isDone, placed, struck } = play.progress;

  const open = new Set(
    choices.filter(({ id }) => !isDone && !struck.includes(id) && !placed.includes(id)),
  );

  const look = (choice: Choice) => {
    if (struck.includes(choice.id)) {
      return "struck";
    }

    if (open.has(choice)) {
      return "open";
    }

    return play.presses.at(-1) === choice.id ? "right" : "idle";
  };

  useNumberKeys({
    count: choices.length,
    enabled: !isDone && interaction !== "paused",
    onPick: (index) => {
      const choice = choices[index];

      if (!choice || !open.has(choice)) {
        return false;
      }

      play.press(choice.id);
    },
  });

  return (
    <div
      className={cn("gap-2", inRow ? "flex flex-wrap" : "grid")}
      data-slot="guide-choices"
      role="group"
    >
      {choices.map((choice) => {
        const state = look(choice);
        const isCrossed = state === "struck" && choice.text.length <= CROSSED_LENGTH;

        return (
          <Button
            className={cn(
              OPTION_CLASS,
              CHOICE_CLASS[state],
              isCrossed && "no-underline",
              inRow,
              isNudged && open.has(choice) && NUDGE_CLASS,
              usesUp && placed.includes(choice.id) && "invisible",
              isCode && "text-reading px-2.5 font-mono",
            )}
            data-choice={choice.id}
            data-state={state}
            disabled={state !== "open"}
            key={choice.id}
            onClick={() => play.press(choice.id)}
            size="xl"
            translate={isCode ? "no" : undefined}
            variant={state === "open" ? "default" : "outline"}
          >
            {isCrossed ? <XIcon aria-hidden="true" /> : CHOICE_MARK[state]}
            {isCode ? choice.text : <LessonRichText text={choice.text} />}
          </Button>
        );
      })}
    </div>
  );
}

/** Side by side while every answer's longest word fits, and one under another otherwise. */
function placeFor(options: readonly Choice[]) {
  const longest = Math.max(...options.map(({ text }) => text.length));
  const limit = options.length === 2 ? SHORT_ANSWER.pair : SHORT_ANSWER.few;
  return longest <= limit ? "min-w-min flex-1" : null;
}

function PickAnswer({ isNudged, move, play }: AnswerProps<"pick">) {
  const { isCode, options } = move;

  return (
    <Choices
      choices={options}
      inRow={placeFor(options)}
      isCode={isCode}
      isNudged={isNudged}
      play={play}
    />
  );
}

function BuildAnswer({ isNudged, move, play }: AnswerProps<"build">) {
  return (
    <Choices
      choices={move.pieces}
      inRow="min-w-0 grow"
      isCode
      isNudged={isNudged}
      play={play}
      usesUp
    />
  );
}

/**
 * The field's text: what the learner typed, or the right number where they typed something else or
 * nothing, as after "Show me" or in a finished practice opened again.
 */
function useFieldText(
  { move, play }: Pick<AnswerProps<"type">, "move" | "play">,
  typed: number | null,
) {
  const format = useFormatNumber();
  const sent = play.progress.isDone ? Number(play.presses.at(-1)) : typed;

  return sent === null || sent === typed
    ? play.typing
    : format(sent, { maximumFractionDigits: exactDigits(sent, move.unit) });
}

function TypeAnswer({ move, play }: AnswerProps<"type">) {
  const t = useExtracted();
  const locale = useAppLocale();
  const number = parseLocalizedNumber({ locale, text: play.typing });
  const text = useFieldText({ move, play }, number);
  const isAnswered = play.progress.isDone || play.isPast;
  const fieldRef = useRef<HTMLInputElement>(null);

  // A frame later, so it comes after the turn's own focus on the screen. On a phone the keyboard
  // would cover the drawing the answer is read from.
  useEffect(() => {
    const frame = requestAnimationFrame(() => focusOnPointer(fieldRef.current));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();

        if (number !== null) {
          putAwayOnScreenKeyboard();
          play.press(String(number));
        }
      }}
    >
      <label
        className={cn(
          "bg-background flex h-13 min-w-0 flex-1 items-center gap-2 rounded-lg border px-3.5 text-base ring-1 ring-inset",
          isAnswered ? CHOICE_CLASS.right : "border-viz-accent ring-viz-accent",
        )}
      >
        <span className="sr-only">
          <LessonRichText text={move.label} />
        </span>
        <input
          autoComplete="off"
          className="placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent outline-none"
          data-slot="guide-field"
          enterKeyHint="send"
          inputMode="decimal"
          onChange={(event) => play.type(event.target.value)}
          readOnly={isAnswered}
          ref={fieldRef}
          value={text}
        />
        {move.unit && <span className="text-muted-foreground shrink-0">{move.unit}</span>}
      </label>
      <Button
        className="min-h-13 px-5 text-base font-semibold"
        disabled={isAnswered}
        size="xl"
        type="submit"
      >
        {t({
          description: "Button beside a short field in a lesson's practice: sends what was typed.",
          message: "Send",
        })}
      </Button>
    </form>
  );
}

function Controls({ isNudged, play }: { isNudged: boolean; play: GuidePlay }) {
  const { move } = play.turn;

  switch (move.kind) {
    case "pick":
      return <PickAnswer isNudged={isNudged} move={move} play={play} />;
    case "build":
      return <BuildAnswer isNudged={isNudged} move={move} play={play} />;
    case "type":
      return <TypeAnswer key={play.turn.id} isNudged={isNudged} move={move} play={play} />;
    case "look":
    case "set":
    case "tap":
    case "tool":
      return null;
    default:
      return move satisfies never;
  }
}

/** The question over what answers it: what's pressed is the answer. */
export function GuideAnswer({
  className,
  isNudged,
  play,
}: {
  className?: string;
  isNudged: boolean;
  play: GuidePlay;
}) {
  return (
    <div className={cn("flex flex-col gap-3", className)} data-slot="guide-answer">
      {play.turn.ask && <QuestionTitle text={play.turn.ask} />}
      <Controls isNudged={isNudged} play={play} />
    </div>
  );
}
