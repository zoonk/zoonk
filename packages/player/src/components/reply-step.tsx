"use client";

import { parseStepContent } from "@zoonk/core/library/steps/contract/step-contract";
import { type SerializedStep } from "@zoonk/core/player/contracts/prepare-lesson-data";
import { CALL_MARK_CLASS } from "@zoonk/learn/language/conversation/conversation-parts";
import { SLOW_RATE } from "@zoonk/learn/speech/speech-player-provider";
import { useSpokenAudio } from "@zoonk/learn/speech/use-spoken-audio";
import { Bubble, BubbleContent } from "@zoonk/ui/components/bubble";
import { LearnerBubble } from "@zoonk/ui/components/message";
import { cn } from "@zoonk/ui/lib/utils";
import { UserRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useId, useLayoutEffect, useMemo, useRef } from "react";
import { LESSON_CONTENT_ID } from "../lesson/_utils/lesson-focus";
import { type PromptAudio } from "../player-audio-context";
import { type SelectedAnswer, type StepResult } from "../step-answer";
import { getTextDirection } from "./_utils/text-direction";
import { ArrangeWordsInteraction } from "./arrange-words";
import { PromptAudioButton } from "./prompt-audio-button";
import { PromptWord } from "./reading-step";
import { RomanizationText } from "./romanization-text";

type ThreadLine = ReturnType<typeof parseStepContent<"reply">>["thread"][number];

/**
 * A second miss's bar over the bar at rest: its verdict row, Explain's row and their space, then the
 * right sentence with the learner's slip struck in it and the reason, as many lines as they take.
 */
const VERDICT_ROWS_REM = 9;
const REASON_LINE_REM = 1.625;
const ANSWER_LINE_REM = 1.75;
const CHAR_REM = 0.55;
const STRUCK_SHARE = 1.4;

function pixels(value: string) {
  return Number(value.replace("px", "")) || 0;
}

function remToPx(rem: number) {
  return rem * pixels(getComputedStyle(document.documentElement).fontSize);
}

function lineCount({ chars, width }: { chars: number; width: number }) {
  return Math.max(1, Math.ceil(remToPx(chars * CHAR_REM) / width));
}

function verdictRoom({ answer, reason, width }: { answer: string; reason: string; width: number }) {
  const answerLines = lineCount({ chars: answer.length * STRUCK_SHARE, width });
  const reasonLines = reason ? lineCount({ chars: reason.length, width }) : 0;

  return remToPx(
    VERDICT_ROWS_REM + reasonLines * REASON_LINE_REM + (answerLines - 1) * ANSWER_LINE_REM,
  );
}

function bottomOf(element: Element) {
  return element.getBoundingClientRect().bottom;
}

/**
 * Earlier lines leave through the top, whole, until the tallest verdict fits under the bank: the
 * bank rises with the bar into that room, and nothing above it moves. A restored verdict already has its bar, so
 * only reserve room for it once editing resumes.
 */
function useLinesThatFit({
  answer,
  atRest,
  reason,
}: {
  answer: string;
  atRest: boolean;
  reason: string;
}) {
  const stripRef = useRef<HTMLOListElement>(null);
  const measuredAtRest = useRef(false);

  useLayoutEffect(() => {
    const strip = stripRef.current;
    const layout = strip?.closest("[data-slot=interactive-step-layout]");
    const scroller = document.querySelector(`#${LESSON_CONTENT_ID}`);

    if (!strip || !layout || !scroller || (!atRest && measuredAtRest.current)) {
      return;
    }

    const fit = () => {
      const bubble = layout.querySelector("[data-slot=word-answer]");
      const bank = layout.querySelector("[data-slot=word-bank]");
      const bar = document.querySelector("[data-slot=bottom-bar]");

      if (!bubble || !bank || layout.getClientRects().length === 0) {
        return;
      }

      const lines = [...strip.children].filter((line) => line instanceof HTMLElement);

      for (const line of lines) {
        line.hidden = false;
      }

      const { paddingBottom, rowGap } = getComputedStyle(layout);
      const gap = pixels(rowGap);
      const padding = pixels(paddingBottom);
      const lineGap = pixels(getComputedStyle(strip).rowGap);
      const bankTop = bank.getBoundingClientRect().top;

      const shownBottom = Math.min(
        bottomOf(scroller),
        bar?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY,
      );

      let room =
        shownBottom - bottomOf(bank) - padding + Math.max(0, bankTop - bottomOf(bubble) - gap);

      measuredAtRest.current = atRest;
      const needed = atRest ? verdictRoom({ answer, reason, width: layout.clientWidth }) : 0;

      for (const line of lines) {
        if (room >= needed) {
          break;
        }

        room += line.getBoundingClientRect().height + lineGap;
        line.hidden = true;
      }
    };

    fit();

    const observer = new ResizeObserver(fit);
    observer.observe(scroller);
    document.fonts.addEventListener("loadingdone", fit);

    return () => {
      document.fonts.removeEventListener("loadingdone", fit);
      observer.disconnect();
    };
  }, [answer, atRest, reason]);

  return stripRef;
}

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

function SceneRow({ scene }: { scene: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3" data-slot="reply-scene">
      <span aria-hidden="true" className={cn(CALL_MARK_CLASS, "bg-secondary")}>
        <UserRoundIcon />
      </span>
      <p className="text-muted-foreground min-w-0 text-sm leading-snug">{scene}</p>
    </div>
  );
}

function EarlierLine({ language, line }: { language: string; line: ThreadLine }) {
  const t = useExtracted();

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
                "[spoken-lead-in] Read by a screen reader before one of the learner's earlier lines in a lesson's conversation.",
              message: "You said:",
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
          <BubbleContent className="text-muted-foreground flex flex-col rounded-bl-sm">
            {text}
          </BubbleContent>
        </Bubble>
      ) : (
        <LearnerBubble className="text-muted-foreground flex flex-col text-sm">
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
  const audio = useLineAudio({ arrived, language, text: line.text });

  return (
    <div
      className={cn(
        "flex items-center gap-2",
        continues && "motion-safe:animate-in motion-safe:fade-in motion-safe:duration-base",
      )}
    >
      <Bubble variant="outline">
        <BubbleContent className="text-reading flex min-w-11 flex-col gap-0.5 rounded-bl-sm leading-normal [&_button]:after:absolute [&_button]:after:inset-0">
          <span className="sr-only">
            {t({
              description:
                "[spoken-lead-in] Read by a screen reader before the other person's line in a lesson's conversation.",
              message: "They say:",
            })}{" "}
          </span>
          <span dir={getTextDirection(language)} lang={language}>
            <PromptWord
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
  step,
}: {
  arrived: boolean;
  continues: boolean;
  isLocked: boolean;
  language: string;
  onSelectAnswer: (answer: SelectedAnswer | null) => void;
  result?: StepResult;
  selectedAnswer?: SelectedAnswer;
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

  const earlier = content.thread.slice(0, -1);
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
      <SceneRow scene={content.scene} />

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

      <p className="text-muted-foreground mt-2 self-end text-end text-sm" id={cueId}>
        {content.cue}
      </p>
    </ArrangeWordsInteraction>
  );
}
