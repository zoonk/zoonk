"use client";

import { type CheckpointQuestion } from "@zoonk/core/checkpoints/checkpoint-contract";
import { playSound, preloadSounds } from "@zoonk/ui/lib/sounds";
import { useExtracted } from "next-intl";
import { useEffect, useMemo } from "react";
import { type AnswerFeel, AnswerFeelContext, useCheckSound } from "../_components/answer-feel";
import { QuestionActions, QuestionMainAction } from "../_components/question-actions";
import { QuestionLead } from "../_components/question-title";
import { TaskHeaderSegments, TaskHeaderTitle } from "../_components/task-header";
import { TaskActionBar } from "../_components/task-layout";
import { useScreenAtTop } from "../_utils/use-screen-at-top";
import { focusQuestion } from "../questions/focus-question";
import { ItemSetStimulus } from "../questions/item-set-stimulus";
import { NumericAnswerField } from "../questions/numeric-answer-field";
import { TypedAnswerField } from "../questions/typed-answer-field";
import { TrueFalseQuestion } from "../session/question-block/true-false-question";
import { TaskStudyBlockSkipMenu } from "../session/study-block-skip-menu";
import { useCheckpointScreen } from "./checkpoint-context";
import { NoVerdictStep } from "./checkpoint-empty";
import { CheckpointFrame, useCheckpointError } from "./checkpoint-frame";
import { useChallengeName } from "./checkpoint-labels";
import { CheckpointOptions } from "./checkpoint-options";
import { useDuelAside } from "./duel-aside";
import { DuelBand, DuelDecisionLine } from "./duel-band";
import { getAnswerBeat, getShieldCracks } from "./duel-ending";
import { loadDuelShowdown } from "./load-duel-showdown";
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
  const { checkpoint, duel } = useCheckpointScreen();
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

  const choice = feedback?.itemId === question.itemId ? feedback.answer : selected;

  if (question.format === "trueFalse") {
    const answer = choice && "isTrue" in choice ? choice : null;

    return (
      <TrueFalseQuestion
        allowBlank={false}
        disabled={locked}
        onChange={(next) => duel.select(next && "isTrue" in next ? next : null)}
        result={
          verdict && answer ? { answer, correct: verdict.isCorrect ? answer.isTrue : null } : null
        }
        statement={question.question}
        trueFalseLabels={checkpoint.trueFalseLabels}
        value={answer}
      />
    );
  }

  return (
    <CheckpointOptions
      locked={pending}
      onSelect={duel.select}
      question={question}
      selected={choice}
      verdict={verdict}
    />
  );
}

function QuestionCard({ question }: { question: CheckpointQuestion }) {
  const { duel } = useCheckpointScreen();
  const { feedback } = duel.state;
  const verdict = feedback?.itemId === question.itemId ? { isCorrect: feedback.isCorrect } : null;

  return (
    <div className="flex flex-col gap-4" data-slot="checkpoint-question" ref={focusQuestion}>
      <QuestionLead question={question} withTitle={question.format !== "trueFalse"}>
        <DuelAnswer question={question} verdict={verdict} />
      </QuestionLead>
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
  const t = useExtracted();
  const { error, feedback, pending, selected } = duel.state;
  const answered = !question || feedback !== null;

  return (
    <QuestionMainAction
      action={answered ? "continue" : "check"}
      busy={pending}
      disabled={!answered && !selected}
      onPress={() => {
        if (error) {
          void duel.retry();
          return;
        }

        void (answered ? duel.next() : duel.confirm());
      }}
    >
      {error ? t("Try again") : undefined}
    </QuestionMainAction>
  );
}

function DuelBar() {
  const { duel } = useCheckpointScreen();
  const { feedback } = duel.state;
  const error = useCheckpointError();
  const tone = feedback?.isCorrect ? "right" : "wrong";

  return (
    <TaskActionBar
      arrives
      band={feedback && <DuelBand isCorrect={feedback.isCorrect} />}
      note={error}
      tone={feedback ? tone : undefined}
    >
      <QuestionActions>
        <DuelAction />
      </QuestionActions>
    </TaskActionBar>
  );
}

/** A pick answers with `select`; a check with the duel's hit or block, or a plain right or miss. */
function useDuelFeel(): AnswerFeel {
  const { duel, soundsEnabled } = useCheckpointScreen();
  const isDuel = useIsDuel();
  const { feedback } = duel.state;
  const silent = !soundsEnabled;

  useEffect(() => {
    preloadSounds(
      isDuel
        ? ["select", "crack", "knock", "shatter", "encore"]
        : ["select", "right", "miss", "done"],
    );

    if (isDuel) {
      void loadDuelShowdown().catch(() => null);
    }
  }, [isDuel]);

  const plain = feedback?.isCorrect ? "right" : "miss";
  const beat = feedback && isDuel ? getAnswerBeat(feedback.isCorrect).sound : plain;
  useCheckSound({ check: feedback, silent, sound: beat });

  return useMemo(
    () => ({ arrives: true, onPick: () => playSound("select", { silent }) }),
    [silent],
  );
}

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
        <TricksterArt cracks={getShieldCracks({ broken, segments: plates })} outcome={decision} />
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
  const feel = useDuelFeel();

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
    <AnswerFeelContext value={feel}>
      <CheckpointFrame
        aside={empty ? null : aside}
        bar={<DuelBar />}
        headerEnd={<TaskStudyBlockSkipMenu canSkip={score.answered === 0} />}
        headerTitle={<TaskHeaderTitle spoken={isDuel} title={name} />}
        progress={empty ? undefined : progress}
      >
        {question && <DuelRecording question={question} />}
        {question && <QuestionCard key={question.itemId} question={question} />}
        {!question && (empty ? <NoVerdictStep /> : <DuelOver />)}
      </CheckpointFrame>
    </AnswerFeelContext>
  );
}
