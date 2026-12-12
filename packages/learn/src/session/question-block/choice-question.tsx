"use client";

import { useNumberKeys } from "@zoonk/ui/hooks/use-keyboard";
import { shortcutKeys } from "@zoonk/ui/lib/shortcuts";
import { useRef, useState } from "react";
import { useAnswerFeel } from "../../_components/answer-feel";
import { AnswerOption, AnswerOptionGroup } from "../../_components/answer-option";
import { useFocusMainActionWhenComplete } from "../../_components/question-actions";
import { ItemLine } from "../../questions/item-text";
import {
  type OptionSelect,
  PickRule,
  isCompletePick,
  isMultiPick,
  togglePick,
} from "../../questions/pick-rule";

export type ChoiceResult = { correct: readonly number[]; picked: readonly number[] };

type ChoicePick = { selectedIndex: number } | { selectedIndexes: number[] };

function getOptionResult({ index, result }: { index: number; result: ChoiceResult | null }) {
  if (!result) {
    return null;
  }

  if (result.correct.includes(index)) {
    return "right";
  }

  return result.picked.includes(index) ? "wrong" : null;
}

/** The host gets the answer once it's complete, null before. `describedBy` names a line read with the options. */
export function ChoiceQuestion({
  initialPicks,
  describedBy,
  disabled,
  onChange,
  options,
  result,
  select,
}: {
  initialPicks?: number[];
  describedBy?: string;
  disabled: boolean;
  onChange: (answer: ChoicePick | null) => void;
  options: readonly string[];
  result: ChoiceResult | null;
  select: OptionSelect | null;
}) {
  const [picks, setPicks] = useState<number[]>(initialPicks ?? []);
  const groupRef = useRef<HTMLDivElement>(null);
  const locked = disabled || result !== null;
  const multi = isMultiPick(select);
  const shownPicks = result?.picked ?? picks;
  const { onPick } = useAnswerFeel();

  // "Select all that apply" counts as answered after one pick, while the learner may still pick more.
  useFocusMainActionWhenComplete({
    complete: multi && select !== "all" && isCompletePick({ picks, select }),
    containerRef: groupRef,
  });

  const pick = (index: number) => {
    onPick();

    if (multi) {
      const next = togglePick(picks, index);
      setPicks(next);
      onChange(isCompletePick({ picks: next, select }) ? { selectedIndexes: next } : null);
      return;
    }

    const cleared = picks[0] === index;
    setPicks(cleared ? [] : [index]);
    onChange(cleared ? null : { selectedIndex: index });
  };

  useNumberKeys({ count: options.length, enabled: !locked, onPick: pick });

  return (
    <div className="flex flex-col gap-3">
      {multi && <PickRule select={select} />}

      <AnswerOptionGroup
        aria-describedby={describedBy}
        ref={groupRef}
        role={multi ? "group" : "radiogroup"}
      >
        {options.map((option, index) => (
          <AnswerOption
            aria-keyshortcuts={shortcutKeys("pick", index)}
            disabled={locked}
            key={option}
            marker={index + 1}
            onClick={() => pick(index)}
            picked={shownPicks.includes(index)}
            result={getOptionResult({ index, result })}
            role={multi ? "checkbox" : "radio"}
          >
            <ItemLine text={option} />
          </AnswerOption>
        ))}
      </AnswerOptionGroup>
    </div>
  );
}
