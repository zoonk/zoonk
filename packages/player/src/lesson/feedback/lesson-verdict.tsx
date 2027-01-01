"use client";

import { type ActivityReadings } from "@zoonk/core/library/activities/activity-readings";
import {
  VERDICT_TONE,
  type Verdict,
  VerdictBar,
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
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import {
  SpokenDisputeAction,
  SpokenDisputedLines,
  isDisputed,
} from "@zoonk/learn/speech/spoken-dispute";
import { useExtracted } from "next-intl";
import { usePromptAudio } from "../../player-audio-context";
import { isDrawnBoard } from "../_utils/drawn-steps";
import { hasWordBank, isSolution } from "../_utils/lesson-steps";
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
  getBarAnswer,
  getBarReason,
  revealsGuess,
  useVisibleCorrection,
} from "./lesson-correction";
import { VerdictRightAnswer } from "./verdict-right-answer";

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

export function useShownVerdict(): ShownVerdict | null {
  const { state } = useLessonPlayer();
  const step = usePresentedStep();

  if (!step) {
    return null;
  }

  const answer = state.answers[step.id];

  if (state.missedTry) {
    // A tool says what came out of a try itself, beside where it happened.
    if (step.kind === "activity") {
      return null;
    }

    return { answer, fixing: true, result: state.missedTry, step };
  }

  const result = state.results[step.id];

  if (step.kind === "activity" && step.content.practice && !result?.checked) {
    return null;
  }

  return state.phase === "feedback" && result ? { answer, fixing: false, result, step } : null;
}

export function getVerdict({ result, step }: Pick<ShownVerdict, "result" | "step">): Verdict {
  if (result.disputed) {
    return "notCounted";
  }

  if (step.kind === "hook") {
    return result.isCorrect ? "guessRight" : "guess";
  }

  if (result.isGuess && !result.isCorrect) {
    return "guess";
  }

  if (isDrawnBoard(step)) {
    return "inPlace";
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
 * A line built from tiles shows the right one alone: the learner just goes on.
 */
function useUncheckedReason({ result, step }: Pick<ShownVerdict, "result" | "step">) {
  const t = useExtracted();
  const { slots } = useLessonPlayerConfig();

  if (result.checked || result.answerText === null) {
    return null;
  }

  if (hasWordBank(step) && result.correctAnswer) {
    return null;
  }

  if (slots.uncheckedReason) {
    return slots.uncheckedReason;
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

  const firstTry = template === "matchPairs";

  const count =
    shown.fixing || !shown.result.checked ? null : getVerdictCount({ ...shown, firstTry });

  if (end || save || count) {
    return (
      <>
        {count && (
          <VerdictBarCount>
            {firstTry && (
              <span className="sr-only">
                {t({
                  description:
                    "Label beside a fraction like 2 of 3 showing how many pairs were correct on the first attempt, before any corrections.",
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

/**
 * Said with the verdict, tiles put right in place included, since the header's new segment is only
 * drawn.
 */
function ComesBack({ shown }: { shown: ShownVerdict }) {
  const t = useExtracted();
  const { state } = useLessonPlayer();

  const returns = !shown.fixing && state.queue.includes(shown.step.id, state.position + 1);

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
  const unchecked = useUncheckedReason(shown);

  const feedback = getBarReason(shown, lesson.language);
  const { reason } = feedback;

  const visible = useVisibleCorrection(shown);
  const revealed = revealsGuess(shown, answer, reason);

  if (isSolution(shown.answer)) {
    return (
      <VerdictBar aria-label={t("Answer feedback")} tone="neutral">
        {result.feedback && (
          <VerdictBarReason className="block!">
            <LessonRichText text={result.feedback} />
          </VerdictBarReason>
        )}
        <ComesBack shown={shown} />
        {explains && <VerdictExplainRow />}
      </VerdictBar>
    );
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
        <VerdictRightAnswer
          answer={answer}
          hidden={Boolean(visible) || shown.step.kind === "spokenAnswer"}
          shown={shown}
        />
      )}

      {(unchecked ?? reason) && (
        <VerdictBarReason className={revealed ? "block!" : undefined}>
          {unchecked ?? (reason && <FeedbackReason card={feedback.card} reason={reason} />)}
        </VerdictBarReason>
      )}

      <ComesBack shown={shown} />
      {explains && <VerdictExplainRow />}
    </VerdictBar>
  );
}

function FeedbackReason({ card, reason }: { card?: string; reason: string }) {
  const t = useExtracted();

  return (
    <>
      {card && <>{t("“{card}”", { card })} </>}
      <LessonRichText text={reason} />
    </>
  );
}

export function usePracticeAssessment(readings?: ActivityReadings | null) {
  const t = useExtracted();

  if (readings?.kind !== "sketch" || !readings.assessment) {
    return null;
  }

  const issues = {
    blank: t("The page looks blank."),
    unreadable: t("The drawing is hard to see. Try a clearer photo."),
    unrelated: t("This doesn’t look like the drawing in the task."),
  };

  const { right, subject, points } = readings.assessment;
  return { points: subject === "drawing" ? points : [issues[subject]], right };
}

export function PracticeVerdict({
  verdict,
  points,
}: {
  verdict: "correct" | "almost";
  points: string[];
}) {
  const t = useExtracted();

  return (
    <VerdictBar aria-label={t("Answer feedback")} tone={VERDICT_TONE[verdict]}>
      <VerdictBarHeader>
        <VerdictBarVerdict verdict={verdict} />
      </VerdictBarHeader>
      {points.map((point) => (
        <VerdictBarReason key={point}>{point}</VerdictBarReason>
      ))}
      <VerdictExplainRow />
    </VerdictBar>
  );
}
