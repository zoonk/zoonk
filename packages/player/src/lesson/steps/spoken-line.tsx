"use client";

import { AnswerDiffFix } from "@zoonk/learn/_components/answer-diff-parts";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { keepSpacedMarks } from "@zoonk/utils/spaced-marks";
import { segmentWords } from "@zoonk/utils/string";
import { EyeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Fragment } from "react";
import { PromptAudioAfterText } from "../../components/prompt-audio-button";
import { QuestionText } from "../../components/question-text";
import { usePromptAudio } from "../../player-audio-context";
import { type LessonStepResult } from "../lesson-player-types";
import { type StepOf } from "./lesson-step-view-props";

/** Wide enough to tell a short word from a long one, never which word it is. */
const WORD_WIDTHS = ["w-8", "w-12", "w-16", "w-20"] as const;
const LETTERS_PER_WIDTH = 3;

function getWordWidth(word: string) {
  const step = Math.ceil(word.length / LETTERS_PER_WIDTH) - 1;
  return WORD_WIDTHS[Math.min(Math.max(step, 0), WORD_WIDTHS.length - 1)];
}

/** One bar over each word of the line, and the button that shows it. */
function CoveredLine({
  disabled,
  onShow,
  text,
}: {
  disabled: boolean;
  onShow: () => void;
  text: string;
}) {
  const t = useExtracted();

  return (
    <>
      {segmentWords(text).map((word, index) => (
        <span
          aria-hidden="true"
          className={cn("bg-muted h-6 rounded-md", getWordWidth(word))}
          // oxlint-disable-next-line react/no-array-index-key -- A line's words are fixed and can repeat, so their place is their identity.
          key={index}
        />
      ))}

      <Button
        aria-label={t({
          description:
            "Button beside a sentence the learner has to say from memory. It shows the hidden sentence.",
          message: "Show the sentence",
        })}
        disabled={disabled}
        onClick={onShow}
        size="icon"
        variant="ghost"
      >
        <EyeIcon aria-hidden="true" className="size-5" />
      </Button>
    </>
  );
}

/**
 * The line, with the words that came out as others marked once it's checked. A line with none of its
 * words said has nothing to tell apart.
 */
function MarkedLine({ result, text }: { result: LessonStepResult | undefined; text: string }) {
  const line = keepSpacedMarks(text);
  const words = result?.checked && !result.disputed ? (result.heard?.words ?? []) : [];

  if (!words.some((word) => word.status === "correct")) {
    return line;
  }

  const missed = new Set(
    words.filter((word) => word.status !== "correct").map(({ text: word }) => word),
  );

  const asWritten = text.split(/\s+/u);

  return line.split(/\s+/u).map((word, index) => (
    // oxlint-disable-next-line react/no-array-index-key -- A line's words are fixed and can repeat, so their place is their identity.
    <Fragment key={index}>
      {index > 0 && " "}
      {missed.has(asWritten[index] ?? word) ? <AnswerDiffFix>{word}</AnswerDiffFix> : word}
    </Fragment>
  ));
}

/**
 * The line and its sound. The sound waits while the microphone is on, or it would be in the take.
 */
function SpokenLine({
  as: Tag,
  className,
  recording,
  result,
  step,
}: {
  as: "h2" | "p";
  className: string;
  recording: boolean;
  result: LessonStepResult | undefined;
  step: StepOf<"spokenAnswer">;
}) {
  const audio = usePromptAudio();
  const { language, targetText } = step.content;

  return (
    <div className={className}>
      <Tag className="inline" lang={language}>
        <MarkedLine result={result} text={targetText} />
      </Tag>
      {audio && <PromptAudioAfterText audio={audio} disabled={recording} />}
    </div>
  );
}

/** A line the learner already met, asked for by its meaning. Shown, it takes the bars' place. */
export function LineFromMemory({
  covered,
  onShow,
  recording,
  result,
  step,
}: {
  covered: boolean;
  onShow: () => void;
  recording: boolean;
  result: LessonStepResult | undefined;
  step: StepOf<"spokenAnswer">;
}) {
  const { prompt, romanization, targetText, translation } = step.content;

  return (
    <div className="flex flex-col gap-4">
      <QuestionText>{translation ?? prompt}</QuestionText>

      <div aria-live="polite" className="flex min-h-9 flex-wrap items-center gap-1.5">
        {covered ? (
          // Shown, the line plays, so it can't be while the microphone is on.
          <CoveredLine disabled={recording} onShow={onShow} text={targetText} />
        ) : (
          <div>
            <SpokenLine
              as="p"
              className="text-lg"
              recording={recording}
              result={result}
              step={step}
            />
            {romanization && <p className="text-muted-foreground text-sm">{romanization}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

export function TargetText({
  recording,
  result,
  step,
}: {
  recording: boolean;
  result: LessonStepResult | undefined;
  step: StepOf<"spokenAnswer">;
}) {
  const { romanization, targetText, translation } = step.content;
  const showsTranslation = translation && translation.trim() !== targetText.trim();

  return (
    <div className="flex flex-col gap-1">
      <SpokenLine
        as="h2"
        className="text-spoken"
        recording={recording}
        result={result}
        step={step}
      />
      {romanization && <p className="text-muted-foreground text-sm">{romanization}</p>}
      {showsTranslation && (
        <p className="text-muted-foreground text-sm">{keepSpacedMarks(translation)}</p>
      )}
    </div>
  );
}
