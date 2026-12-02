"use client";

import { type CheckpointQuestion } from "@zoonk/core/checkpoints/checkpoint-contract";
import { playSound, preloadSounds } from "@zoonk/ui/lib/sounds";
import { useExtracted } from "next-intl";
import { useEffect, useRef } from "react";
import { QuestionActions, QuestionMainAction } from "../_components/question-actions";
import { QuestionTitle } from "../_components/question-title";
import { TaskHeaderSegments, TaskHeaderTitle } from "../_components/task-header";
import { TaskActionBar } from "../_components/task-layout";
import { useAnswerAboveBar } from "../_utils/use-answer-above-bar";
import { useScreenAtTop } from "../_utils/use-screen-at-top";
import { ItemSetStimulus } from "../questions/item-set-stimulus";
import { ItemSupport } from "../questions/item-text";
import { NumericAnswerField } from "../questions/numeric-answer-field";
import { TypedAnswerField } from "../questions/typed-answer-field";
import { TaskStudyBlockSkipMenu } from "../session/study-block-skip-menu";
import { useCheckpointScreen } from "./checkpoint-context";
import { NoVerdictStep } from "./checkpoint-empty";
import { CheckpointFrame, useCheckpointError } from "./checkpoint-frame";
import { useChallengeName } from "./checkpoint-labels";
import { CheckpointOptions } from "./checkpoint-options";
import { useDuelAside } from "./duel-aside";
import { DuelBand, DuelDecisionLine } from "./duel-band";
import { getAnswerBeat, getShieldCracks } from "./duel-ending";
import { TricksterArt } from "./trickster-art";
import { TricksterShield } from "./trickster-shield";
import { useDuelCount, useDuelQuestions, useIsDuel } from "./use-duel-count";

const PERCENT = 100;

function getVerdictResult(verdict: { isCorrect: boolean } | null) {
  if (!verdict) {
    return null;
  }

  return verdict.isCorrect ? "correct" : "wrong";
}

function DuelAnswer({
  question,
  verdict,
}: {
  question: CheckpointQuestion;
  verdict: { isCorrect: boolean } | null;
}) {
  const { duel } = useCheckpointScreen();
  const { feedback, pending, selected } = duel.state;
  const locked = verdict !== null || pending;

  if (question.format === "numeric") {
    return (
      <NumericAnswerField
        locked={locked}
        onChange={(number) => duel.select(number === null ? null : { number })}
        onSubmit={() => void duel.confirm()}
        result={getVerdictResult(verdict)}
        unit={question.unit}
      />
    );
  }

  if (question.format === "typed") {
    return (
      <TypedAnswerField
        locked={locked}
        onChange={(text) => duel.select(text ? { text } : null)}
        onSubmit={() => void duel.confirm()}
        result={getVerdictResult(verdict)}
      />
    );
  }

  return (
    <CheckpointOptions
      locked={pending}
      onSelect={duel.select}
      question={question}
      selected={feedback?.itemId === question.itemId ? feedback.answer : selected}
      verdict={verdict}
    />
  );
}

function QuestionCard({ question }: { question: CheckpointQuestion }) {
  const { duel } = useCheckpointScreen();
  const { feedback } = duel.state;
  const verdict = feedback?.itemId === question.itemId ? { isCorrect: feedback.isCorrect } : null;

  return (
    <div className="flex flex-col gap-4" data-slot="checkpoint-question">
      <ItemSupport context={question.context} image={question.image} visual={question.visual} />
      <QuestionTitle text={question.question} />

      <DuelAnswer question={question} verdict={verdict} />
    </div>
  );
}

function DuelRecording({ question }: { question: CheckpointQuestion }) {
  const { checkpoint, duel } = useCheckpointScreen();
  const { set } = question;

  if (!set?.listening) {
    return null;
  }

  const onRecording = checkpoint.questions.filter((other) => other.set?.id === set.id);

  return (
    <ItemSetStimulus
      askedIn={checkpoint.blockId}
      key={set.id}
      questions={{
        current: onRecording.findIndex((other) => other.itemId === question.itemId),
        prompts: onRecording.map((other) => other.question),
      }}
      set={set}
      transcript={duel.state.transcripts[set.id] ?? null}
    />
  );
}

/** Once an answer is checked the main action is Continue: the fight's beat never holds the learner. */
function DuelAction() {
  const { duel } = useCheckpointScreen();
  const { question } = useDuelQuestions();
  const { feedback, pending, selected } = duel.state;
  const answered = !question || feedback !== null;

  return (
    <QuestionMainAction
      action={answered ? "continue" : "check"}
      busy={pending}
      disabled={!answered && !selected}
      onPress={() => void (answered ? duel.next() : duel.confirm())}
    />
  );
}

/** After a check the bar is the fight's beat, and the answer the learner gave stays above it. */
function DuelBar() {
  const { duel } = useCheckpointScreen();
  const { feedback } = duel.state;
  const error = useCheckpointError();
  const bar = useAnswerAboveBar();
  const tone = feedback?.isCorrect ? "right" : "wrong";

  return (
    <TaskActionBar
      arrives
      band={feedback && <DuelBand isCorrect={feedback.isCorrect} />}
      note={error}
      ref={bar}
      tone={feedback ? tone : undefined}
    >
      <QuestionActions>
        <DuelAction />
      </QuestionActions>
    </TaskActionBar>
  );
}

/** Each answer's sound plays once, as its verdict lands: the shield's in a duel. */
function useAnswerSound() {
  const { duel, soundsEnabled } = useCheckpointScreen();
  const isDuel = useIsDuel();
  const played = useRef<string | null>(null);
  const { feedback } = duel.state;

  useEffect(() => {
    preloadSounds(isDuel ? ["crack", "knock", "shatter", "encore"] : ["right", "miss", "done"]);
  }, [isDuel]);

  useEffect(() => {
    if (!feedback || played.current === feedback.itemId) {
      return;
    }

    played.current = feedback.itemId;
    const plain = feedback.isCorrect ? "right" : "miss";
    const sound = isDuel ? getAnswerBeat(feedback.isCorrect).sound : plain;
    playSound(sound, { silent: !soundsEnabled });
  }, [feedback, isDuel, soundsEnabled]);
}

/** A duel opened again after its last answer: how the fight stands, and the way on to its ending. */
function DuelOver() {
  const t = useExtracted();
  const isDuel = useIsDuel();
  const { broken, decision, plates } = useDuelCount();

  if (!isDuel || !decision) {
    return (
      <p className="text-foreground text-reading leading-6" role="status">
        {t("Every question is answered.")}
      </p>
    );
  }

  return (
    <div className="flex flex-col items-center gap-4 py-8 text-center" role="status">
      <span aria-hidden="true" className="with-aside:hidden flex">
        <TricksterArt cracks={getShieldCracks({ broken, segments: plates })} />
      </span>
      <p className="text-xl leading-7 font-semibold tracking-[-0.02em]">
        <DuelDecisionLine decision={decision} />
      </p>
    </div>
  );
}

export function CheckpointDuelView() {
  const t = useExtracted();
  const { checkpoint } = useCheckpointScreen();
  const { position, question, score, segments, total } = useDuelQuestions();
  const { beat, broken, chances, decision, misses, plates } = useDuelCount();
  const aside = useDuelAside();
  const name = useChallengeName(checkpoint);
  const isDuel = useIsDuel();
  const empty = total === 0;
  const current = Math.min(position + 1, total);
  const label = t("Question {current, number} of {total, number}", { current, total });
  const value = total > 0 ? (score.answered / total) * PERCENT : 0;
  useScreenAtTop(question?.itemId ?? "over");
  useAnswerSound();

  const shieldThenQuestions = (
    <>
      <TricksterShield
        beat={beat}
        broken={broken}
        chances={chances}
        className="with-aside:hidden"
        held={decision === "lost"}
        label={label}
        misses={misses}
        segments={plates}
        value={value}
      />
      <div className="without-aside:hidden">
        <TaskHeaderSegments label={label} segments={segments} value={value} />
      </div>
    </>
  );

  const progress = isDuel ? { bar: shieldThenQuestions } : { label, segments, value };

  return (
    <CheckpointFrame
      aside={empty ? null : aside}
      bar={<DuelBar />}
      headerEnd={<TaskStudyBlockSkipMenu disabled={score.answered > 0} />}
      headerTitle={<TaskHeaderTitle spoken={isDuel} title={name} />}
      progress={empty ? undefined : progress}
    >
      {question && <DuelRecording question={question} />}
      {question && <QuestionCard key={question.itemId} question={question} />}
      {!question && (empty ? <NoVerdictStep /> : <DuelOver />)}
    </CheckpointFrame>
  );
}
