"use client";

import {
  type PronunciationAnswerGrade,
  type PronunciationReviewsView,
} from "@zoonk/core/language/pronunciation/pronunciation-contract";
import { BottomBarBandSlot } from "@zoonk/ui/components/bottom-bar-band";
import { Button } from "@zoonk/ui/components/button";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { RotateCcwIcon, SkipForwardIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useQuestionRunFeel } from "../../_components/answer-feel";
import { AnswersSaveError } from "../../_components/save-error";
import { TaskHeaderMenu, TaskHeaderTitle } from "../../_components/task-header";
import { TASK_WRAPPING_ACTION_CLASS, TaskActions } from "../../_components/task-layout";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { LearnLink } from "../../learn-link";
import { goBackToApp } from "../../shell/app-history";
import { TaskFrame, TaskMainButton, TaskMainLink } from "../../shell/task-frame";
import { RecordButton } from "../../speech/record-button";
import { RecordCue } from "../../speech/record-cue";
import { type RecordProblem, useRecordNote } from "../../speech/record-note";
import { useSpokenDisputeNote } from "../../speech/spoken-dispute";
import { PronunciationRoundEnd } from "./pronunciation-round-end";
import { PronunciationVerdict } from "./pronunciation-verdict";
import {
  PronunciationSentence,
  SentenceReplayButton,
  useSentenceListen,
  useWordRecorder,
} from "./pronunciation-word-card";
import { type PronunciationRoundActions, usePronunciationRound } from "./use-pronunciation-round";

export type {
  PronunciationAnswerOutcome,
  PronunciationRoundActions,
} from "./use-pronunciation-round";

const PERCENT = 100;

/** Back to the page that opened the round, as its ✕ goes. */
function leaveRound(event: React.MouseEvent<HTMLAnchorElement>) {
  if (goBackToApp()) {
    event.preventDefault();
  }
}

/**
 * Skip goes to the next sentence, or to the result after the last one. A round with nothing
 * counted has no result, so there it leaves (`leaveHref`).
 */
function WordMenu({
  disabled,
  leaveHref,
  onSkip,
}: {
  disabled: boolean;
  leaveHref: string | null;
  onSkip: () => void;
}) {
  const t = useExtracted();

  return (
    <TaskHeaderMenu>
      <DropdownMenuItem
        disabled={disabled}
        onClick={leaveHref ? undefined : onSkip}
        render={leaveHref ? <LearnLink href={leaveHref} onClick={leaveRound} /> : undefined}
      >
        <SkipForwardIcon aria-hidden="true" />
        {t("Skip")}
      </DropdownMenuItem>
    </TaskHeaderMenu>
  );
}

function useWordTake({
  mic,
  pending,
  ready,
}: {
  mic: ReturnType<typeof useWordRecorder>;
  pending: boolean;
  ready: { notice: RecordProblem | null } | null;
}) {
  const t = useExtracted();
  const on = mic.recorder.status === "acquiring" || mic.recorder.status === "recording";

  const note = useRecordNote({
    checking: pending,
    noSpeech: t("We couldn't hear the whole sentence. Try again."),
    problem: ready?.notice,
    recording: on,
    unavailable: mic.available ? null : t("We can't use your microphone, so skip this sentence."),
  });

  const prompt = ready?.notice
    ? null
    : t({
        description:
          "Before recording a sentence. “Speak now” must match the cue shown when the microphone is on.",
        message: "Say the sentence after “Speak now”",
      });

  const cue =
    ready && mic.available ? (
      <RecordCue checking={pending} prompt={prompt} recorder={mic.recorder} />
    ) : null;

  return { cue, note, on };
}

/** A graded take sounds right or wrong once, as a lesson's spoken answer does. */
function useGradeSound(step: ReturnType<typeof usePronunciationRound>["step"]) {
  const graded = step.kind === "word" && step.word.kind === "graded" ? step.word.grade : null;
  useQuestionRunFeel({ check: graded, isCorrect: graded?.isCorrect ?? null });
  return graded;
}

export function PronunciationReviewScreen({
  actions,
  buddy,
  exitHref,
  reviews,
}: {
  actions: PronunciationRoundActions;
  buddy?: LearnBuddy | null;
  exitHref: string;
  reviews: PronunciationReviewsView;
}) {
  const t = useExtracted();
  const round = usePronunciationRound({ actions, sentences: reviews.sentences });
  const mic = useWordRecorder(round.record);
  const { current, step } = round;
  const total = round.segments.length;
  const ready = step.kind === "word" && step.word.kind === "ready" ? step.word : null;
  const take = useWordTake({ mic, pending: round.isPending, ready });
  const graded = useGradeSound(step);
  const disputeNote = useSpokenDisputeNote(round.graded?.dispute);

  const listen = useSentenceListen({
    language: reviews.language,
    recording: take.on,
    sentence: current ?? null,
  });

  if (step.kind === "result" || !current) {
    return (
      <PronunciationRoundEnd
        buddy={buddy}
        exitHref={exitHref}
        nextDay={reviews.nextDay}
        result={step.kind === "result" ? step.result : null}
      />
    );
  }

  const isLast = round.index + 1 === total;
  // The last sentence of a round with nothing counted ends it with nothing to show.
  const leaveHref = isLast && !round.counted ? exitHref : null;

  const position = t("Sentence {current, number} of {total, number}", {
    current: round.index + 1,
    total,
  });

  return (
    <BottomBarBandSlot>
      <TaskFrame
        exitHref={exitHref}
        exitToApp
        footer={
          <>
            {round.failures > 0 && !round.isPending && (
              <AnswersSaveError failures={round.failures} onRetry={round.retryFinish} />
            )}
            <WordActions
              available={mic.available}
              graded={graded}
              isLast={isLast}
              leaveHref={leaveHref}
              mic={mic.recorder}
              replay={<SentenceReplayButton listen={listen} />}
              round={round}
            />
          </>
        }
        footerNote={ready ? take.note : disputeNote}
        headerEnd={
          !graded &&
          mic.available && (
            <WordMenu
              disabled={round.isPending || take.on}
              leaveHref={leaveHref}
              onSkip={round.next}
            />
          )
        }
        headerTitle={<TaskHeaderTitle title={t("Say it again")} />}
        progress={{
          label: position,
          segments: round.segments,
          value: ((round.index + (graded ? 1 : 0)) / total) * PERCENT,
        }}
      >
        <PronunciationSentence
          cue={take.cue}
          grade={round.marked}
          key={current.id}
          language={reviews.language}
          listen={listen}
          sentence={current}
        />
        <PronunciationVerdict
          graded={round.graded}
          onDispute={round.dispute}
          spokenTakes={round.spokenTakes}
          word={current.word}
        />
      </TaskFrame>
    </BottomBarBandSlot>
  );
}

function WordActions({
  available,
  graded,
  isLast,
  leaveHref,
  mic,
  replay,
  round,
}: {
  available: boolean;
  graded: PronunciationAnswerGrade | null;
  isLast: boolean;
  /** Where the last action leaves to when the round has nothing counted. */
  leaveHref: string | null;
  mic: ReturnType<typeof useWordRecorder>["recorder"];
  replay: React.ReactNode;
  round: ReturnType<typeof usePronunciationRound>;
}) {
  const t = useExtracted();

  if (graded) {
    // On the last sentence, a dispute on its way decides whether the round has a result.
    const decidingEnd = isLast && round.graded?.dispute?.status === "sending";

    return (
      <TaskActions
        secondary={
          !graded.isCorrect && (
            <Button
              className={TASK_WRAPPING_ACTION_CLASS}
              disabled={round.isPending}
              onClick={round.tryAgain}
              size="lg"
              variant="outline"
            >
              <RotateCcwIcon aria-hidden="true" />
              {t("Try again")}
            </Button>
          )
        }
      >
        {replay}
        {leaveHref ? (
          <TaskMainLink href={leaveHref} toApp>
            {t("Done")}
          </TaskMainLink>
        ) : (
          <TaskMainButton busy={round.isPending || decidingEnd} onClick={round.next}>
            {isLast ? t("See result") : t("Continue")}
          </TaskMainButton>
        )}
      </TaskActions>
    );
  }

  if (!available) {
    return (
      <TaskActions>
        {leaveHref ? (
          <TaskMainLink href={leaveHref} toApp>
            {t("Done")}
          </TaskMainLink>
        ) : (
          <TaskMainButton busy={round.isPending} onClick={round.next}>
            {t("Skip")}
          </TaskMainButton>
        )}
      </TaskActions>
    );
  }

  return (
    <TaskActions>
      {replay}
      <RecordButton
        busy={mic.status === "acquiring" || round.isPending}
        disabled={round.isPending}
        elapsedMs={mic.elapsedMs}
        onStart={() => void mic.start()}
        onStop={mic.stop}
        recording={mic.status === "recording"}
      />
    </TaskActions>
  );
}
