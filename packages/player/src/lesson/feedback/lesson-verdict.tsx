"use client";

import { parseStepContent } from "@zoonk/core/library/steps/contract/step-contract";
import {
  VERDICT_TONE,
  type Verdict,
  VerdictBar,
  VerdictBarAnswer,
  VerdictBarCount,
  VerdictBarFix,
  VerdictBarHeader,
  VerdictBarReason,
  VerdictBarSave,
  VerdictBarStreak,
  VerdictBarStruck,
  VerdictBarVerdict,
  type VerdictSave,
  type VerdictTone,
} from "@zoonk/learn/_components/verdict-bar";
import { VerdictBarEnd } from "@zoonk/learn/_components/verdict-bar-end";
import { VerdictExplainRow } from "@zoonk/learn/_components/verdict-explain";
import { useCountOf } from "@zoonk/learn/_utils/count-of";
import { getVerdictReason } from "@zoonk/learn/_utils/verdict-reason";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import {
  SpokenDisputeAction,
  SpokenDisputedLines,
  isDisputed,
} from "@zoonk/learn/speech/spoken-dispute";
import { useExtracted } from "next-intl";
import { Fragment } from "react";
import { usePromptAudio } from "../../player-audio-context";
import { type AnswerDiffPart, diffAnswer, placeCorrections } from "../_utils/answer-diff";
import { getVerdictCount } from "../_utils/verdict-count";
import { useLessonPlayer, useLessonPlayerConfig } from "../lesson-player-context";
import { type LessonPlayerState } from "../lesson-player-state";
import {
  type LessonPlayerAnswer,
  type LessonStepResult,
  type PlayableLibraryStep,
} from "../lesson-player-types";
import { usePresentedStep } from "../lesson-prompt";

/**
 * A check's verdict on the screen in view. `fixing` is a first miss the learner fixes themselves:
 * the verdict alone, with the answer still hidden.
 */
export type ShownVerdict = {
  answer: LessonPlayerAnswer | undefined;
  fixing: boolean;
  result: LessonStepResult;
  step: PlayableLibraryStep;
};

/** A challenge ends on its own debrief, so it has no verdict in the bar. */
export function useShownVerdict(): ShownVerdict | null {
  const { state } = useLessonPlayer();
  const step = usePresentedStep();

  if (!step || step.kind === "challenge") {
    return null;
  }

  const answer = state.answers[step.id];

  if (state.missedTry) {
    return { answer, fixing: true, result: state.missedTry, step };
  }

  const result = state.results[step.id];

  return state.phase === "feedback" && result ? { answer, fixing: false, result, step } : null;
}

export function getVerdict({ result, step }: Pick<ShownVerdict, "result" | "step">): Verdict {
  if (result.disputed) {
    return "notCounted";
  }

  if (step.kind === "hook") {
    return result.isCorrect ? "guessRight" : "guess";
  }

  if (!result.checked) {
    return result.answerText === null ? "sampleAnswer" : "unchecked";
  }

  if (result.isCorrect) {
    return result.spelling ? "typo" : "correct";
  }

  return result.score !== null && result.score > 0 ? "almost" : "incorrect";
}

export function getVerdictTone(shown: ShownVerdict): VerdictTone {
  return VERDICT_TONE[getVerdict(shown)];
}

/** Past this, a right answer is a passage to read in Explain, not the bar's one line. */
export const ANSWER_LENGTH = 120;

const SENTENCE_KINDS = new Set<PlayableLibraryStep["kind"]>([
  "fillBlank",
  "listening",
  "reading",
  "spokenAnswer",
  "typedAnswer",
]);

/** The sentence as the learner left it: a filled blank's words alone say nothing of where they went. */
function getWrittenAnswer({ answer, result, step }: ShownVerdict): string | null {
  if (step.kind === "fillBlank" && answer?.kind === "fillBlank") {
    const { template } = parseStepContent("fillBlank", step.exercise.content);

    return template
      .split("[BLANK]")
      .map((segment, index) => `${segment}${answer.userAnswers[index] ?? ""}`)
      .join("");
  }

  return result.answerText;
}

export type BarAnswer =
  | { kind: "diff"; parts: AnswerDiffPart[] }
  | { kind: "missing"; text: string }
  | { kind: "text"; text: string };

function getMissAnswer(shown: ShownVerdict): BarAnswer | null {
  const { result, step } = shown;
  const written = SENTENCE_KINDS.has(step.kind) ? getWrittenAnswer(shown) : null;

  const placed =
    written && result.corrections.length > 0
      ? placeCorrections({ answer: written, corrections: result.corrections })
      : null;

  if (placed) {
    return { kind: "diff", parts: placed };
  }

  if (result.correctAnswer && result.correctAnswer.length <= ANSWER_LENGTH) {
    const parts = written ? diffAnswer({ answer: written, correct: result.correctAnswer }) : null;
    return parts ? { kind: "diff", parts } : { kind: "text", text: result.correctAnswer };
  }

  const missed = result.keyPoints?.find((point) => !point.met);
  return missed ? { kind: "missing", text: missed.text } : null;
}

/**
 * What the bar's heaviest line says: on a miss the right answer, with the learner's slip struck in
 * it where they wrote the sentence. A match board marks each pair itself, so it has none.
 */
export function getBarAnswer(shown: ShownVerdict): BarAnswer | null {
  const { fixing, result, step } = shown;

  if (fixing || step.kind === "matchColumns") {
    return null;
  }

  if (!result.checked) {
    return result.correctAnswer && result.correctAnswer.length <= ANSWER_LENGTH
      ? { kind: "text", text: result.correctAnswer }
      : null;
  }

  if (result.isCorrect) {
    return result.spelling ? { kind: "text", text: result.spelling } : null;
  }

  return getMissAnswer(shown);
}

function AnswerParts({ parts }: { parts: AnswerDiffPart[] }) {
  return parts.map((part, index) => {
    const next = parts[index + 1];
    const gap = next && next.kind !== "same" && part.kind !== "same" ? " " : null;
    const key = `${index}-${part.kind}`;

    if (part.kind === "wrong") {
      return (
        <Fragment key={key}>
          <VerdictBarStruck>{part.text}</VerdictBarStruck>
          {gap}
        </Fragment>
      );
    }

    if (part.kind === "right") {
      return (
        <Fragment key={key}>
          <VerdictBarFix>{part.text}</VerdictBarFix>
          {gap}
        </Fragment>
      );
    }

    return <Fragment key={key}>{part.text}</Fragment>;
  });
}

export function BarAnswerText({ answer }: { answer: BarAnswer }) {
  return answer.kind === "diff" ? (
    <AnswerParts parts={answer.parts} />
  ) : (
    <LessonRichText text={answer.text} />
  );
}

/**
 * Why an answer wasn't checked: a question checked a few times today, or a screen a fix changed
 * after the learner started, which has no answer to show since they may still see the old screen.
 */
function useUncheckedReason(result: LessonStepResult): string | null {
  const t = useExtracted();

  if (result.checked || result.answerText === null) {
    return null;
  }

  if (!result.correctAnswer) {
    return t({
      description:
        "Under “Not checked this time”: we corrected this lesson question while the learner was in the lesson, so their answer isn't graded either way.",
      message: "This question was updated after you started, so this answer doesn't count.",
    });
  }

  return t({
    description:
      "Under “Not checked this time”, over a sample answer the learner can compare theirs with.",
    message: "This question was already checked a few times today, so this answer doesn't count.",
  });
}

function getSave({
  result,
  state,
}: {
  result: LessonStepResult;
  state: LessonPlayerState;
}): VerdictSave | null {
  if (result.isCorrect) {
    return null;
  }

  if (result.savedMistake) {
    return "saved";
  }

  return result.savePending && !state.unsavedAnswers ? "pending" : null;
}

function VerdictEnd({ end, shown }: { end?: React.ReactNode; shown: ShownVerdict }) {
  const { screen, state } = useLessonPlayer();
  const countOf = useCountOf();
  const save = shown.fixing ? null : getSave({ result: shown.result, state });
  const count = shown.fixing ? null : getVerdictCount(shown);

  if (end || save || count) {
    return (
      <>
        {count && <VerdictBarCount>{countOf(count.right, count.total)}</VerdictBarCount>}
        {end ?? (save && <VerdictBarSave save={save} />)}
      </>
    );
  }

  return screen.hyperdriveStreak === null ? null : (
    <VerdictBarStreak count={screen.hyperdriveStreak} />
  );
}

/** Said with the verdict, since the header's new segment is only drawn. */
function ComesBack({ shown }: { shown: ShownVerdict }) {
  const t = useExtracted();
  const { state } = useLessonPlayer();

  const returns =
    !shown.fixing &&
    !shown.result.isCorrect &&
    state.queue.includes(shown.step.id, state.position + 1);

  return returns ? (
    <p className="sr-only">{t("This question comes back at the end of the lesson")}</p>
  ) : null;
}

/** "I said it right" where the host can send it and the take is still open to it. */
function DisputeAction({ shown }: { shown: ShownVerdict }) {
  const { actions } = useLessonPlayer();
  const { adapters } = useLessonPlayerConfig();
  const { dispute } = shown.result;

  return adapters.spokenTakes ? (
    <SpokenDisputeAction
      dispute={dispute}
      onDispute={() => actions.disputeSpokenAnswer(shown.step.id)}
    />
  ) : null;
}

/**
 * The lesson's verdict for the bottom bar's band: the small label, the right answer on a miss as
 * its heaviest line, one reason, and the row that opens everything else (`explains`). `end` closes
 * the verdict's line in place of the lesson's own mark, where another task replays the step. A
 * spoken take the learner disputed shows only that it doesn't count.
 */
export function LessonVerdict({
  end,
  explains,
  shown,
}: {
  end?: React.ReactNode;
  explains: boolean;
  shown: ShownVerdict;
}) {
  const t = useExtracted();
  const { adapters, lesson } = useLessonPlayerConfig();
  const { fixing, result } = shown;
  const audio = usePromptAudio();
  const listenAgain = fixing && shown.step.kind === "listening" && audio && !audio.failed;
  const answer = getBarAnswer(shown);
  const unchecked = useUncheckedReason(result);

  const { reason } = getVerdictReason({
    feedback: fixing || !result.checked ? null : result.feedback,
    language: lesson.language,
  });

  if (result.disputed) {
    return (
      <VerdictBar aria-label={t("Answer feedback")} tone={getVerdictTone(shown)}>
        <SpokenDisputedLines
          dispute={isDisputed(result.dispute) ? result.dispute : null}
          sendRecording={adapters.spokenTakes?.sendRecording}
        />
      </VerdictBar>
    );
  }

  return (
    <VerdictBar aria-label={t("Answer feedback")} tone={getVerdictTone(shown)}>
      <VerdictBarHeader>
        <VerdictBarVerdict verdict={getVerdict(shown)} />
        <VerdictBarEnd>
          <VerdictEnd end={end} shown={shown} />
          <DisputeAction shown={shown} />
        </VerdictBarEnd>
      </VerdictBarHeader>

      {listenAgain && <VerdictBarReason>{t("Listen again")}</VerdictBarReason>}
      {answer && (
        <VerdictBarAnswer missing={answer.kind === "missing"}>
          <BarAnswerText answer={answer} />
        </VerdictBarAnswer>
      )}

      {(unchecked ?? reason) && (
        <VerdictBarReason>
          {unchecked ?? (reason && <LessonRichText text={reason} />)}
        </VerdictBarReason>
      )}

      <ComesBack shown={shown} />
      {explains && <VerdictExplainRow />}
    </VerdictBar>
  );
}
