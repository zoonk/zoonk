"use client";

import { isSituationStep } from "@zoonk/core/lesson-player/lesson-run";
import {
  VERDICT_TONE,
  type Verdict,
  VerdictBar,
  VerdictBarAnswer,
  VerdictBarCount,
  VerdictBarHeader,
  VerdictBarReason,
  VerdictBarSave,
  VerdictBarStreak,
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
import { usePromptAudio } from "../../player-audio-context";
import { isSolution } from "../_utils/lesson-steps";
import { getVerdictCount } from "../_utils/verdict-count";
import { useLessonPlayer, useLessonPlayerConfig } from "../lesson-player-context";
import { type LessonPlayerState } from "../lesson-player-state";
import {
  type LessonPlayerAnswer,
  type LessonStepResult,
  type PlayableLibraryStep,
} from "../lesson-player-types";
import { usePresentedStep } from "../lesson-prompt";
import {
  BarAnswerText,
  getBarAnswer,
  getBarFeedback,
  revealsGuess,
  useVisibleCorrection,
} from "./lesson-correction";
import { SituationOutcome } from "./situation-outcome";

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

/** A case's verdicts are its picks' (`challenge-verdict`), so its check shows none here. */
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

  if (isSituationStep(step)) {
    return "guess";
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
  return isSolution(shown.answer) ? "neutral" : VERDICT_TONE[getVerdict(shown)];
}

/**
 * Why an answer wasn't checked: a question checked a few times today, or a screen a fix changed
 * after the learner started, which has no answer to show since they may still see the old screen.
 * A reply shows its right reply alone: the learner just goes on.
 */
function useUncheckedReason({ result, step }: Pick<ShownVerdict, "result" | "step">) {
  const t = useExtracted();

  if (result.checked || result.answerText === null) {
    return null;
  }

  if (step.kind === "reply" && result.correctAnswer) {
    return null;
  }

  if (!result.correctAnswer) {
    return t({
      description:
        "Under “Not checked this time”: we corrected this lesson question while the learner was in the lesson, so their answer isn't graded either way.",
      message: "This question was updated after you started, so this answer doesn’t count.",
    });
  }

  return t({
    description:
      "Under “Not checked this time”, over a sample answer the learner can compare theirs with.",
    message: "This question was already checked a few times today, so this answer doesn’t count.",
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
  const t = useExtracted();
  const save = shown.fixing ? null : getSave({ result: shown.result, state });
  const template = shown.step.kind === "activity" ? shown.step.content.template : null;

  const firstTry = template === "matchPairs" || template === "stepSolver";

  const count =
    shown.fixing || !shown.result.checked || template === "categorize"
      ? null
      : getVerdictCount(shown);

  if (end || save || count) {
    return (
      <>
        {count && (
          <VerdictBarCount>
            {firstTry && (
              <span className="sr-only">
                {t({
                  description:
                    "Label beside a fraction like 2 of 3 showing how many pairs or steps were correct on the first attempt, before any corrections.",
                  message: "First try",
                })}{" "}
              </span>
            )}
            {countOf(count.right, count.total)}
          </VerdictBarCount>
        )}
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

function SolutionVerdict({ explains, shown }: { explains: boolean; shown: ShownVerdict }) {
  const t = useExtracted();
  const { feedback } = shown.result;

  return (
    <VerdictBar aria-label={t("Answer feedback")} tone="neutral">
      {feedback && (
        <VerdictBarReason className="block!">
          <LessonRichText text={feedback} />
        </VerdictBarReason>
      )}
      <ComesBack shown={shown} />
      {explains && <VerdictExplainRow />}
    </VerdictBar>
  );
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
  const unchecked = useUncheckedReason(shown);

  const { reason } = getVerdictReason({
    feedback: getBarFeedback(shown),
    language: lesson.language,
  });

  const visible = useVisibleCorrection(shown);
  const revealed = revealsGuess(shown, answer, reason);

  if (isSituationStep(shown.step)) {
    return <SituationOutcome shown={shown} />;
  }

  if (isSolution(shown.answer)) {
    return <SolutionVerdict explains={explains} shown={shown} />;
  }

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
      {answer && !revealed && (
        <VerdictBarAnswer
          className={visible ? "sr-only" : undefined}
          missing={answer.kind === "missing"}
        >
          <BarAnswerText answer={answer} />
        </VerdictBarAnswer>
      )}

      {(unchecked ?? reason) && (
        <VerdictBarReason className={revealed ? "block!" : undefined}>
          {unchecked ?? (reason && <LessonRichText text={reason} />)}
        </VerdictBarReason>
      )}

      <ComesBack shown={shown} />
      {explains && <VerdictExplainRow />}
    </VerdictBar>
  );
}
