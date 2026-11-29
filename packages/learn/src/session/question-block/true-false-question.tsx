"use client";

import { type TrueFalseLabels } from "@zoonk/core/library/exams/true-false-labels";
import { useNumberKeys } from "@zoonk/ui/hooks/use-keyboard";
import { shortcutKeys } from "@zoonk/ui/lib/shortcuts";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { AnswerOption, AnswerOptionGroup } from "../../_components/answer-option";
import { QuestionTitle, type QuestionTitleProps } from "../../_components/question-title";
import { useTrueFalseLabels } from "../../questions/use-true-false-labels";
import { parseRichBlocks } from "../../rich-text/rich-text-parser";
import { useSpokenText } from "../../rich-text/use-spoken-text";

const SWIPE_THRESHOLD_PX = 90;
const TILT_DEGREES_PER_PX = 0.06;

type TrueFalseAnswer = { dontKnow: true } | { isTrue: boolean };

export type TrueFalseResult = { answer: TrueFalseAnswer; correct: boolean | null };

type Option = { answer: TrueFalseAnswer; key: "blank" | "false" | "true" };

const FALSE_OPTION: Option = { answer: { isTrue: false }, key: "false" };
const TRUE_OPTION: Option = { answer: { isTrue: true }, key: "true" };
const BLANK_OPTION: Option = { answer: { dontKnow: true }, key: "blank" };

/** In reading order, so the number keys follow them: false, blank, true. */
const THREE_OPTIONS = [FALSE_OPTION, BLANK_OPTION, TRUE_OPTION];
const TWO_OPTIONS = [FALSE_OPTION, TRUE_OPTION];

function isSameAnswer(a: TrueFalseAnswer | null, b: TrueFalseAnswer): boolean {
  if (!a) {
    return false;
  }

  return "isTrue" in a ? "isTrue" in b && a.isTrue === b.isTrue : "dontKnow" in b;
}

function getOptionResult({ option, result }: { option: Option; result: TrueFalseResult | null }) {
  if (!result) {
    return null;
  }

  if (
    result.correct !== null &&
    "isTrue" in option.answer &&
    option.answer.isTrue === result.correct
  ) {
    return "right";
  }

  // A blank is neither right nor wrong: it stays picked, never red.
  return isSameAnswer(result.answer, option.answer) && "isTrue" in option.answer ? "wrong" : null;
}

function isShown({ option, result }: { option: Option; result: TrueFalseResult | null }) {
  if (!result) {
    return true;
  }

  return getOptionResult({ option, result }) !== null || isSameAnswer(result.answer, option.answer);
}

function useSwipe({ enabled, onSwipe }: { enabled: boolean; onSwipe: (isTrue: boolean) => void }) {
  const [drag, setDrag] = useState<{ originX: number; x: number } | null>(null);
  const offset = drag ? drag.x - drag.originX : 0;

  return {
    handlers: {
      onPointerCancel: () => setDrag(null),
      onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => {
        if (!enabled) {
          return;
        }

        event.currentTarget.setPointerCapture(event.pointerId);
        setDrag({ originX: event.clientX, x: event.clientX });
      },
      onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => {
        setDrag((current) => (current ? { ...current, x: event.clientX } : current));
      },
      onPointerUp: () => {
        setDrag(null);

        if (enabled && Math.abs(offset) >= SWIPE_THRESHOLD_PX) {
          onSwipe(offset > 0);
        }
      },
    },
    offset,
  };
}

export function TrueFalseQuestion({
  allowBlank,
  disabled,
  onChange,
  result,
  statement,
  title,
  trueFalseLabels,
}: {
  allowBlank: boolean;
  disabled: boolean;
  onChange: (answer: TrueFalseAnswer | null) => void;
  result: TrueFalseResult | null;
  statement: string;
  title?: QuestionTitleProps;
  trueFalseLabels: TrueFalseLabels;
}) {
  const t = useExtracted();
  const spoken = useSpokenText();
  const { answerLabel } = useTrueFalseLabels(trueFalseLabels);
  const [picked, setPicked] = useState<TrueFalseAnswer | null>(null);
  const locked = disabled || result !== null;

  const scrollsSideways = parseRichBlocks(statement).some(
    (block) => block.kind === "table" || block.kind === "code",
  );

  const canSwipe = !locked && !scrollsSideways;
  const options = allowBlank ? THREE_OPTIONS : TWO_OPTIONS;
  const shownPick = result?.answer ?? picked;

  const pick = (answer: TrueFalseAnswer) => {
    const next = isSameAnswer(picked, answer) ? null : answer;
    setPicked(next);
    onChange(next);
  };

  // A swipe picks its side, and doing it again keeps it picked.
  const swipe = useSwipe({
    enabled: canSwipe,
    onSwipe: (isTrue) => {
      setPicked({ isTrue });
      onChange({ isTrue });
    },
  });

  useNumberKeys({
    count: options.length,
    enabled: !locked,
    onPick: (index) => {
      const option = options[index];

      if (!option) {
        return false;
      }

      pick(option.answer);
    },
  });

  return (
    <div className="flex flex-col gap-4">
      <div
        className={cn(
          "bg-card ring-border flex w-full items-start rounded-xl p-5 text-left ring-1 select-none ring-inset",
          "motion-safe:transition-transform",
          scrollsSideways ? "touch-auto" : "touch-pan-y",
          canSwipe && "cursor-grab active:cursor-grabbing",
        )}
        style={{
          transform: swipe.offset
            ? `translateX(${swipe.offset}px) rotate(${swipe.offset * TILT_DEGREES_PER_PX}deg)`
            : undefined,
        }}
        {...swipe.handlers}
      >
        <QuestionTitle
          {...title}
          className="min-w-0 flex-1"
          muted={result !== null}
          text={statement}
        />
      </div>

      <AnswerOptionGroup aria-label={spoken.blocks(statement)}>
        {options.map((option, index) =>
          isShown({ option, result }) ? (
            <AnswerOption
              aria-keyshortcuts={shortcutKeys("pick", index)}
              disabled={locked}
              key={option.key}
              marker={index + 1}
              onClick={() => pick(option.answer)}
              picked={isSameAnswer(shownPick, option.answer)}
              result={getOptionResult({ option, result })}
            >
              {"isTrue" in option.answer ? answerLabel(option.answer.isTrue) : t("Leave blank")}
            </AnswerOption>
          ) : null,
        )}
      </AnswerOptionGroup>
    </div>
  );
}
