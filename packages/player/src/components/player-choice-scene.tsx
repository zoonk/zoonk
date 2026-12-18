"use client";

import { useAnswerFeel } from "@zoonk/learn/_components/answer-feel";
import { AnswerOption, AnswerOptionGroup } from "@zoonk/learn/_components/answer-option";
import { type AnswerOptionResult } from "@zoonk/learn/_components/answer-tone";
import { useNumberKeys } from "@zoonk/ui/hooks/use-keyboard";
import { shortcutKeys } from "@zoonk/ui/lib/shortcuts";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { usePlayerInteractionState } from "../player-context";
import { PlayerRichText } from "./player-rich-text";
import { ContextText, QuestionText } from "./question-text";
import { InteractiveStepLayout } from "./step-layouts";

type PlayerChoiceSceneOption = {
  content: React.ReactNode;
  isCorrect: boolean;
  key: string;
  tag?: React.ReactNode;
};

function getOptionResult({
  isChecked,
  isCorrect,
  isGuess,
  isPicked,
}: {
  isChecked: boolean;
  isCorrect: boolean;
  isGuess: boolean;
  isPicked: boolean;
}): AnswerOptionResult | null {
  if (!isChecked) {
    return null;
  }

  if (isCorrect) {
    return "right";
  }

  if (!isPicked) {
    return null;
  }

  return isGuess ? "guess" : "wrong";
}

export function PlayerChoiceScene({ children }: { children: React.ReactNode }) {
  return <InteractiveStepLayout data-slot="player-choice-scene">{children}</InteractiveStepLayout>;
}

export function PlayerChoiceScenePrompt({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3" data-slot="player-choice-scene-prompt">
      {children}
    </div>
  );
}

export function PlayerChoiceSceneContext({ children }: { children?: string | null }) {
  if (!children) {
    return null;
  }

  return <ContextText>{children}</ContextText>;
}

export function PlayerChoiceSceneQuestion({ children }: { children?: string | null }) {
  if (!children) {
    return null;
  }

  return <QuestionText>{children}</QuestionText>;
}

export function PlayerChoiceSceneOptionText({ children }: { children: React.ReactNode }) {
  return (
    <span data-slot="player-choice-scene-option-text">
      {typeof children === "string" ? <PlayerRichText text={children} /> : children}
    </span>
  );
}

export function PlayerChoiceSceneOptions({
  ariaLabel,
  columns = 2,
  isChecked = false,
  isGuess = false,
  isLocked = false,
  layout = "list",
  onSelect,
  options,
  pickedCorrect,
  selectedKey,
}: {
  ariaLabel?: string;
  /** A grid's columns, decided before the check so a verdict never moves an option. */
  columns?: 1 | 2;
  isChecked?: boolean;
  isGuess?: boolean;
  isLocked?: boolean;
  layout?: "grid" | "list";
  onSelect: (key: string) => void;
  options: readonly PlayerChoiceSceneOption[];
  pickedCorrect?: boolean;
  selectedKey: string | null;
}) {
  const t = useExtracted();
  const interactionState = usePlayerInteractionState();
  const isDisabled = isLocked || isChecked;
  const { arrives, onPick } = useAnswerFeel();

  const pick = (key: string) => {
    onPick();
    onSelect(key);
  };

  const hasKeys = !isDisabled && interactionState !== "paused";

  useNumberKeys({
    count: options.length,
    enabled: hasKeys,
    onPick: (index) => {
      const option = options[index];

      if (option) {
        pick(option.key);
      }
    },
  });

  return (
    <AnswerOptionGroup
      aria-label={ariaLabel ?? t("Answer options")}
      arrives={arrives}
      className={cn(
        layout === "grid" && "grid gap-3",
        layout === "grid" && (columns === 2 ? "grid-cols-2" : "grid-cols-1"),
      )}
      data-slot="player-choice-scene-options"
    >
      {options.map((option, index) => {
        const isPicked = selectedKey === option.key;

        const result = getOptionResult({
          isChecked,
          isCorrect: isPicked
            ? (pickedCorrect ?? option.isCorrect)
            : pickedCorrect !== true && option.isCorrect,
          isGuess,
          isPicked,
        });

        return (
          <AnswerOption
            aria-keyshortcuts={hasKeys ? shortcutKeys("pick", index) : undefined}
            disabled={isDisabled}
            guessed={isGuess}
            key={option.key}
            layout={layout === "grid" ? "stacked" : "row"}
            marker={index + 1}
            onClick={() => pick(option.key)}
            picked={isPicked}
            result={result}
            tag={option.tag}
          >
            {option.content}
          </AnswerOption>
        );
      })}
    </AnswerOptionGroup>
  );
}
