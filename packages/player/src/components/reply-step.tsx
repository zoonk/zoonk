"use client";

import { parseStepContent } from "@zoonk/core/library/steps/contract/step-contract";
import { type SerializedStep } from "@zoonk/core/player/contracts/prepare-lesson-data";
import { CALL_MARK_CLASS } from "@zoonk/learn/language/conversation/conversation-parts";
import { SLOW_RATE } from "@zoonk/learn/speech/speech-player-provider";
import { useSpokenAudio } from "@zoonk/learn/speech/use-spoken-audio";
import { Bubble, BubbleContent } from "@zoonk/ui/components/bubble";
import { LearnerBubble } from "@zoonk/ui/components/message";
import { useHugLines } from "@zoonk/ui/hooks/use-hug-lines";
import { cn } from "@zoonk/ui/lib/utils";
import { UserRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useId, useMemo, useRef } from "react";
import { type PromptAudio } from "../player-audio-context";
import { type SelectedAnswer, type StepResult } from "../step-answer";
import { getTextDirection } from "./_utils/text-direction";
import { useLinesThatFit } from "./_utils/use-lines-that-fit";
import { ArrangeWordsInteraction } from "./arrange-words";
import { PromptAudioButton } from "./prompt-audio-button";
import { PromptWord } from "./reading-step";
import { RomanizationText } from "./romanization-text";

type ThreadLine = ReturnType<typeof parseStepContent<"reply">>["thread"][number];

/** Their line plays once as it arrives, on the learner's Continue; a reload, Back or a revisit is still. */
function useLineAudio({
  arrived,
  language,
  text,
}: {
  arrived: boolean;
  language: string;
  text: string;
}): PromptAudio | null {
  const { cancel, isAvailable, speak, state } = useSpokenAudio(language);
  const playedRef = useRef(!arrived);

  useEffect(() => {
    if (arrived && isAvailable && !playedRef.current) {
      playedRef.current = true;
      speak({ segments: [text] });
    }
  }, [arrived, isAvailable, speak, text]);

  const playing = state.status === "playing" || state.status === "loading";

  if (!isAvailable) {
    return null;
  }

  return {
    failed: state.status === "failed",
    playing: playing ? "normal" : null,
    toggle: () => (playing ? cancel() : speak({ segments: [text] })),
    toggleSlow: () => speak({ rate: SLOW_RATE, segments: [text] }),
  };
}

function PartnerRow({ partner }: { partner: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3" data-slot="reply-partner">
      <span aria-hidden="true" className={cn(CALL_MARK_CLASS, "bg-secondary")}>
        <UserRoundIcon />
      </span>
      <p className="text-muted-foreground min-w-0 text-sm leading-snug">{partner}</p>
    </div>
  );
}

function EarlierLine({ language, line }: { language: string; line: ThreadLine }) {
  const t = useExtracted();
  const hugRef = useHugLines<HTMLDivElement>();

  const text = (
    <>
      <span className="sr-only">
        {line.speaker === "them"
          ? t({
              description:
                "[spoken-lead-in] Read by a screen reader before the other person's line in a lesson's conversation.",
              message: "They say:",
            })
          : t({
              description:
                "[spoken-lead-in] Read by a screen reader before one of the learner's lines in a lesson's conversation, like a script names who speaks: present tense, the same form as \"They say:\". After a miss the line is the right reply, which the learner didn't say.",
              message: "You say:",
            })}{" "}
      </span>
      <span dir={getTextDirection(language)} lang={language}>
        {line.text}
      </span>
    </>
  );

  return (
    <li className="flex flex-col">
      {line.speaker === "them" ? (
        <Bubble variant="outline">
          <BubbleContent className="text-muted-foreground flex flex-col rounded-bl-sm" ref={hugRef}>
            {text}
          </BubbleContent>
        </Bubble>
      ) : (
        <LearnerBubble className="text-muted-foreground flex flex-col text-sm" ref={hugRef}>
          {text}
        </LearnerBubble>
      )}
    </li>
  );
}

function TheirLine({
  arrived,
  continues,
  language,
  line,
}: {
  arrived: boolean;
  continues: boolean;
  language: string;
  line: ThreadLine;
}) {
  const t = useExtracted();
  const bubbleRef = useRef<HTMLDivElement>(null);
  const hugRef = useHugLines<HTMLDivElement>();
  const audio = useLineAudio({ arrived, language, text: line.text });

  return (
    <div
      className={cn(
        "flex items-center gap-2",
        continues && "motion-safe:animate-in motion-safe:fade-in motion-safe:duration-base",
      )}
    >
      <Bubble ref={bubbleRef} variant="outline">
        <BubbleContent
          className="text-reading flex min-w-11 flex-col gap-0.5 rounded-bl-sm leading-normal [&_button]:after:absolute [&_button]:after:inset-0"
          ref={hugRef}
        >
          <span className="sr-only">
            {t({
              description:
                "[spoken-lead-in] Read by a screen reader before the other person's line in a lesson's conversation.",
              message: "They say:",
            })}{" "}
          </span>
          <span dir={getTextDirection(language)} lang={language}>
            <PromptWord
              above={bubbleRef}
              promptWord={{ translation: line.translation ?? null, word: line.text }}
              standalone={false}
            />
          </span>
          <RomanizationText>{line.romanization}</RomanizationText>
        </BubbleContent>
      </Bubble>

      {audio && <PromptAudioButton audio={audio} variant="inline" />}
    </div>
  );
}

/**
 * A turn of a lesson's conversation: their line arrives as the one full-ink bubble, and the learner
 * builds their reply from tiles inside their own bubble, which the cue labels. Earlier lines stay
 * above, muted. `continues` is a turn that follows the last one, where the thread moves up instead
 * of the screen sliding in.
 */
export function ReplyStep({
  arrived,
  continues,
  isLocked,
  language,
  onSelectAnswer,
  result,
  selectedAnswer,
  sentReplies,
  step,
}: {
  arrived: boolean;
  continues: boolean;
  isLocked: boolean;
  language: string;
  onSelectAnswer: (answer: SelectedAnswer | null) => void;
  result?: StepResult;
  selectedAnswer?: SelectedAnswer;
  /** What the learner sent on earlier turns, keyed by the reply the thread writes for each. */
  sentReplies: ReadonlyMap<string, string>;
  step: SerializedStep;
}) {
  const t = useExtracted();
  const cueId = useId();
  const content = useMemo(() => parseStepContent("reply", step.content), [step.content]);

  const stripRef = useLinesThatFit({
    answer: step.sentence?.sentence ?? "",
    atRest: !isLocked && !result,
    reason: step.sentence?.explanation ?? "",
  });

  const earlier = content.thread
    .slice(0, -1)
    .map((line) =>
      line.speaker === "you" ? { ...line, text: sentReplies.get(line.text) ?? line.text } : line,
    );

  const newest = content.thread.at(-1);

  if (!step.sentence || !newest) {
    return null;
  }

  return (
    <ArrangeWordsInteraction
      answerKind="reply"
      bubble={{
        labelledBy: cueId,
        tall: step.wordBankOptions.some((option) => option.romanization),
      }}
      correctWords={step.sentenceWordOptions.map((option) => option.word)}
      isLocked={isLocked}
      onSelectAnswer={onSelectAnswer}
      result={result}
      selectedAnswer={selectedAnswer}
      tileLanguage={language}
      wordBankOptions={step.wordBankOptions}
    >
      <PartnerRow partner={content.partner} />

      <div
        aria-label={t("The conversation so far")}
        className={cn(
          "flex flex-col gap-2",
          continues &&
            "motion-safe:animate-in motion-safe:slide-in-from-bottom-4 motion-safe:duration-base motion-safe:ease-out",
        )}
        role="log"
      >
        {earlier.length > 0 && (
          <ol className="flex flex-col gap-2" ref={stripRef}>
            {earlier.map((line, index) => (
              <EarlierLine
                // oxlint-disable-next-line react/no-array-index-key -- A conversation's lines are fixed and can repeat, so their place is their identity.
                key={index}
                language={language}
                line={line}
              />
            ))}
          </ol>
        )}

        <TheirLine arrived={arrived} continues={continues} language={language} line={newest} />
      </div>

      <p className="mt-2 w-4/5 self-end text-end text-sm text-balance" id={cueId}>
        {content.cue}
      </p>
    </ArrangeWordsInteraction>
  );
}
