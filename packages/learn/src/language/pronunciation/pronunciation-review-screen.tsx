"use client";

import {
  type PronunciationAnswerGrade,
  type PronunciationReviewsView,
  type PronunciationRoundResult,
} from "@zoonk/core/language/pronunciation/pronunciation-contract";
import { BottomBarBand, BottomBarBandSlot } from "@zoonk/ui/components/bottom-bar-band";
import { Button } from "@zoonk/ui/components/button";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { RotateCcwIcon, SkipForwardIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useQuestionRunFeel } from "../../_components/answer-feel";
import { MomentReadouts } from "../../_components/moment-readouts";
import { AnswersSaveError } from "../../_components/save-error";
import { TaskHeaderMenu, TaskHeaderTitle } from "../../_components/task-header";
import { TaskActions } from "../../_components/task-layout";
import {
  VerdictBar,
  VerdictBarAnswer,
  VerdictBarFix,
  VerdictBarHeader,
  VerdictBarStruck,
  VerdictBarVerdict,
} from "../../_components/verdict-bar";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { MomentHeader } from "../../session/moment-header";
import { ResultHeaderTitle, ResultStory } from "../../session/story/result-story";
import { getEarnedBeats } from "../../session/story/story-beats";
import { TaskFrame, TaskMainButton, TaskMainLink } from "../../shell/task-frame";
import { RecordButton } from "../../speech/record-button";
import { RecordCue } from "../../speech/record-cue";
import { type RecordProblem, useRecordNote } from "../../speech/record-note";
import { PronunciationReviewEmpty } from "./pronunciation-review-empty";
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

/**
 * A take's verdict, placed in the bar as a lesson's is. On a miss its one line is what we heard,
 * struck, beside the word, or the word alone when we didn't hear it.
 */
function GradeVerdict({ grade, word }: { grade: PronunciationAnswerGrade; word: string }) {
  const t = useExtracted();
  const tone = grade.isCorrect ? "right" : "wrong";
  const miss = grade.pieces.find((piece) => piece.status && piece.status !== "correct");

  return (
    <BottomBarBand arrives tone={tone}>
      <VerdictBar aria-label={t("Answer feedback")} tone={tone}>
        <VerdictBarHeader>
          <VerdictBarVerdict verdict={grade.isCorrect ? "correct" : "incorrect"} />
        </VerdictBarHeader>

        {miss?.heard && (
          <>
            <VerdictBarAnswer>
              <VerdictBarStruck>{miss.heard}</VerdictBarStruck>{" "}
              <VerdictBarFix>{word}</VerdictBarFix>
            </VerdictBarAnswer>
            <p className="sr-only">{t("We heard “{heard}”", { heard: miss.heard })}</p>
          </>
        )}

        {miss && !miss.heard && <VerdictBarAnswer missing>{word}</VerdictBarAnswer>}
      </VerdictBar>
    </BottomBarBand>
  );
}

function RoundResult({ result }: { result: PronunciationRoundResult | null }) {
  const t = useExtracted();

  return (
    <MomentHeader title={result ? t("Practice done") : t("Nothing said this time")}>
      {result && (
        <MomentReadouts
          brainPower={result.brainPower}
          score={{ answered: result.total, correct: result.correct, spoken: true }}
        />
      )}
    </MomentHeader>
  );
}

function WordMenu({ disabled, onSkip }: { disabled: boolean; onSkip: () => void }) {
  const t = useExtracted();

  return (
    <TaskHeaderMenu>
      <DropdownMenuItem disabled={disabled} onClick={onSkip}>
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

  const listen = useSentenceListen({
    language: reviews.language,
    recording: take.on,
    sentence: current ?? null,
  });

  if (step.kind === "result" || !current) {
    const result = step.kind === "result" ? step.result : null;
    const done = t({ description: "[button] Closes the practice result.", message: "Done" });

    const wayOn = (
      <TaskMainLink href={exitHref} toApp>
        {total === 0 ? t("Continue studying") : done}
      </TaskMainLink>
    );

    const earned = result
      ? getEarnedBeats({
          ceremony: result.ceremony,
          certificates: result.certificates,
          id: "pronunciation",
          missions: result.missionMoment,
          reached: result.reached,
        })
      : [];

    return (
      <ResultStory
        buddy={buddy}
        earned={earned}
        exitHref={exitHref}
        openingSound={result !== null}
        wayOn={wayOn}
      >
        {(page) => (
          <TaskFrame
            exitHref={exitHref}
            exitToApp
            footer={<TaskActions>{page.next ?? wayOn}</TaskActions>}
            headerTitle={<ResultHeaderTitle page={page} title={t("Say it again")} />}
          >
            {total === 0 ? (
              <PronunciationReviewEmpty nextDay={reviews.nextDay} />
            ) : (
              <RoundResult result={result} />
            )}
          </TaskFrame>
        )}
      </ResultStory>
    );
  }

  const isLast = round.index + 1 === total;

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
              mic={mic.recorder}
              replay={<SentenceReplayButton listen={listen} />}
              round={round}
            />
          </>
        }
        footerNote={ready && take.note}
        headerEnd={
          !graded &&
          mic.available && <WordMenu disabled={round.isPending || take.on} onSkip={round.next} />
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
          grade={graded}
          key={current.id}
          language={reviews.language}
          listen={listen}
          sentence={current}
        />
        {graded && <GradeVerdict grade={graded} word={current.word} />}
      </TaskFrame>
    </BottomBarBandSlot>
  );
}

function WordActions({
  available,
  graded,
  isLast,
  mic,
  replay,
  round,
}: {
  available: boolean;
  graded: PronunciationAnswerGrade | null;
  isLast: boolean;
  mic: ReturnType<typeof useWordRecorder>["recorder"];
  replay: React.ReactNode;
  round: ReturnType<typeof usePronunciationRound>;
}) {
  const t = useExtracted();

  if (graded) {
    return (
      <TaskActions>
        {replay}
        {!graded.isCorrect && (
          <Button className="shrink-0" onClick={round.tryAgain} size="lg" variant="outline">
            <RotateCcwIcon aria-hidden="true" />
            {t("Try again")}
          </Button>
        )}
        <TaskMainButton busy={round.isPending} onClick={round.next}>
          {isLast ? t("See result") : t("Continue")}
        </TaskMainButton>
      </TaskActions>
    );
  }

  if (!available) {
    return (
      <TaskActions>
        <TaskMainButton busy={round.isPending} onClick={round.next}>
          {t("Skip")}
        </TaskMainButton>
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
