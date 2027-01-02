"use client";

import { AnswerDiffFix } from "@zoonk/learn/_components/answer-diff-parts";
import { FeedbackLine } from "@zoonk/learn/_components/feedback-line";
import { SoundInBar } from "@zoonk/learn/_components/main-action-slot";
import { TaughtText } from "@zoonk/learn/language/taught-text";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { keepSpacedMarks } from "@zoonk/utils/spaced-marks";
import { segmentWords } from "@zoonk/utils/string";
import { EyeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Fragment } from "react";
import { PromptAudioAfterText, PromptAudioButton } from "../../components/prompt-audio-button";
import { QuestionText } from "../../components/question-text";
import { usePromptAudio } from "../../player-audio-context";
import { Transcript } from "../feedback/heard-transcript";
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

/** From memory, right in words of the learner's own. */
function saidAnother(result: LessonStepResult | undefined) {
  return Boolean(
    result?.isCorrect && result.heard?.words.some((word) => word.status !== "correct"),
  );
}

/**
 * The line, with the words that came out as others marked on a miss. A line with none of its words
 * said has nothing to tell apart.
 */
function MarkedLine({ result, text }: { result: LessonStepResult | undefined; text: string }) {
  const line = keepSpacedMarks(text);
  const isMiss = result?.checked && !result.isCorrect && !result.disputed;
  const words = isMiss ? (result.heard?.words ?? []) : [];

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
 * The line and its sound, which plays from the bar too, where a thumb already is. The sound waits
 * while the microphone is on, or it would be in the take.
 */
function SpokenLine({
  alsoCorrect = false,
  as: Tag,
  className,
  recording,
  result,
  step,
}: {
  /** The learner said it another right way. */
  alsoCorrect?: boolean;
  as: "h2" | "p";
  className: string;
  recording: boolean;
  result: LessonStepResult | undefined;
  step: StepOf<"spokenAnswer">;
}) {
  const audio = usePromptAudio();
  const { language, targetText } = step.content;

  const line = (
    <TaughtText language={language}>
      <MarkedLine result={result} text={targetText} />
    </TaughtText>
  );

  return (
    <div className={className}>
      <Tag className="inline">
        {alsoCorrect ? (
          <FeedbackLine kind="alsoCorrect" labelClassName="text-muted-foreground text-sm">
            {line}
          </FeedbackLine>
        ) : (
          line
        )}
      </Tag>
      {audio && (
        <>
          <PromptAudioAfterText audio={audio} disabled={recording} />
          <SoundInBar>
            <PromptAudioButton audio={audio} disabled={recording} variant="icon" />
          </SoundInBar>
        </>
      )}
    </div>
  );
}

/**
 * A line the learner already met, asked for by its meaning. Shown, it takes the bars' place, under
 * what they said when that was another right way to say it.
 */
export function LineFromMemory({
  busy,
  covered,
  onShow,
  recording,
  result,
  step,
}: {
  /** The answer is being said or checked, so the line stays as it is. */
  busy: boolean;
  covered: boolean;
  onShow: () => void;
  recording: boolean;
  result: LessonStepResult | undefined;
  step: StepOf<"spokenAnswer">;
}) {
  const { prompt, romanization, targetText, translation } = step.content;

  const heard = saidAnother(result) ? result?.heard : null;

  return (
    <div className="flex flex-col gap-4">
      <QuestionText>{translation ?? prompt}</QuestionText>

      {heard && <Transcript heard={heard} step={step} />}

      <div aria-live="polite" className="flex min-h-9 flex-wrap items-center gap-1.5">
        {covered ? (
          // Shown, the line plays, so it can't be while the microphone is on.
          <CoveredLine disabled={busy} onShow={onShow} text={targetText} />
        ) : (
          <div>
            <SpokenLine
              alsoCorrect={Boolean(heard)}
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
