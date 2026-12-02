"use client";

import { type CheckpointQuestion } from "@zoonk/core/checkpoints/checkpoint-contract";
import { BrainIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { QuestionActions, QuestionMainAction } from "../_components/question-actions";
import { QuestionTitle } from "../_components/question-title";
import { StepRow, StepRows } from "../_components/step-card";
import { TaskHeaderSegments, TaskHeaderTitle, type TaskSegment } from "../_components/task-header";
import { TaskMeta } from "../_components/task-meta";
import { useScreenAtTop } from "../_utils/use-screen-at-top";
import { ItemSetStimulus } from "../questions/item-set-stimulus";
import { ItemSupport } from "../questions/item-text";
import { NumericAnswerField } from "../questions/numeric-answer-field";
import { TypedAnswerField } from "../questions/typed-answer-field";
import { TaskStudyBlockSkipMenu } from "../session/study-block-skip-menu";
import { type TaskFrameAside } from "../shell/task-frame";
import { useCheckpointScreen } from "./checkpoint-context";
import { getCurrentQuestion, getDuelScore } from "./checkpoint-duel-state";
import { DuelOver, Verdict } from "./checkpoint-duel-verdict";
import { NoVerdictStep } from "./checkpoint-empty";
import { CheckpointFrame, useCheckpointError } from "./checkpoint-frame";
import { useChallengeName } from "./checkpoint-labels";
import { CheckpointOptions } from "./checkpoint-options";
import { getShieldCracks } from "./duel-ending";
import { TricksterArt } from "./trickster-art";
import { type DuelBeat, TricksterShield, TricksterShieldPlates } from "./trickster-shield";
import { useVerdictReactions } from "./use-verdict-reactions";

const PERCENT = 100;

function useDuelNumbers() {
  const { checkpoint, duel } = useCheckpointScreen();
  const score = getDuelScore({ checkpoint, state: duel.state });
  const question = getCurrentQuestion({ checkpoint, state: duel.state });

  const visibleIds = new Set(checkpoint.questions.map((candidate) => candidate.itemId));
  const removedVerdicts = Object.entries(duel.state.verdicts).filter(([id]) => !visibleIds.has(id));

  const position = question
    ? removedVerdicts.length +
      checkpoint.questions.findIndex((candidate) => candidate.itemId === question.itemId)
    : score.answered - 1;

  const visibleSegments = checkpoint.questions.map((candidate, index): TaskSegment => {
    const verdict = duel.state.verdicts[candidate.itemId];

    if (verdict !== undefined) {
      return verdict ? "right" : "wrong";
    }

    return index + removedVerdicts.length === position ? "current" : "ahead";
  });

  const segments: TaskSegment[] = [
    ...removedVerdicts.map(([, correct]): TaskSegment => (correct ? "right" : "wrong")),
    ...visibleSegments,
  ];

  return { position, question, score, segments, total: score.questions };
}

function getDuelBeat(feedback: { isCorrect: boolean } | null): DuelBeat | null {
  if (!feedback) {
    return null;
  }

  return feedback.isCorrect ? "hit" : "block";
}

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
  const { checkpoint, duel } = useCheckpointScreen();
  const { feedback } = duel.state;
  const verdict = feedback?.itemId === question.itemId ? { isCorrect: feedback.isCorrect } : null;
  const { decision } = getDuelScore({ checkpoint, state: duel.state });

  return (
    <div className="flex flex-col gap-4" data-slot="checkpoint-question">
      <ItemSupport context={question.context} image={question.image} visual={question.visual} />
      <QuestionTitle text={question.question} />

      <DuelAnswer question={question} verdict={verdict} />
      {verdict && <Verdict decision={decision} isCorrect={verdict.isCorrect} />}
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

function DuelAction() {
  const { duel } = useCheckpointScreen();
  const { question, score } = useDuelNumbers();
  const { feedback, pending, selected } = duel.state;
  const answered = !question || feedback !== null;
  const nextAction = score.done ? "seeResult" : "next";

  return (
    <QuestionMainAction
      action={answered ? nextAction : "confirm"}
      busy={pending}
      disabled={!answered && !selected}
      onPress={() => void (answered ? duel.next() : duel.confirm())}
    />
  );
}

function PrizeRow() {
  const t = useExtracted();
  const { checkpoint } = useCheckpointScreen();
  const points = useFormatter().number(checkpoint.reward.brainPower);
  const isWeekly = checkpoint.kind === "weekly";

  return (
    <StepRows>
      <StepRow>
        <BrainIcon aria-hidden="true" />
        <span className="min-w-0 flex-1 font-medium">
          {isWeekly
            ? t({
                description:
                  "Heading of a reward row: the Brain Power that finishing this weekly challenge earns. Not something still to finish.",
                message: "Finishing",
              })
            : t({
                description:
                  "Heading of a reward row: the Brain Power that winning this challenge earns. Not something still to win.",
                message: "Winning",
              })}
        </span>
        <span className="text-brain-text shrink-0 font-mono text-xs tabular-nums">
          {t("+{points}", { points })}
        </span>
      </StepRow>
    </StepRows>
  );
}

function TricksterPanel() {
  const t = useExtracted();
  const { checkpoint } = useCheckpointScreen();
  const { score, total } = useDuelNumbers();
  const trickster = useVerdictReactions();
  const broken = Math.min(score.correct, checkpoint.passMark);
  const toGo = checkpoint.passMark - broken;

  return (
    <>
      <div className="flex flex-col gap-4">
        <TricksterArt
          breaks={score.decision === "won"}
          className="size-26 sm:size-26"
          cracks={getShieldCracks({ broken, segments: checkpoint.passMark })}
          ref={trickster}
        />

        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-medium">{t("The Trickster's shield")}</h3>
          <TricksterShieldPlates broken={score.correct} segments={checkpoint.passMark} />
          <TaskMeta
            facts={[
              score.decision === "won" && t("You won"),
              score.decision === "lost" && t("He won"),
              !score.decision &&
                toGo > 0 &&
                t({
                  description: "Right answers the learner still needs to beat the Trickster.",
                  message: "{count, plural, one {# more to win} other {# more to win}}",
                  values: { count: toGo },
                }),
              !score.decision &&
                t(
                  "{count, plural, =0 {No questions left} one {# question left} other {# questions left}}",
                  { count: total - score.answered },
                ),
            ]}
          />
        </section>
      </div>

      {score.decision !== "lost" && <PrizeRow />}
    </>
  );
}

function useDuelAside(): TaskFrameAside {
  const t = useExtracted();
  const { checkpoint } = useCheckpointScreen();
  const name = useChallengeName(checkpoint);
  const isBoss = checkpoint.kind !== "weekly";

  return {
    children: isBoss ? <TricksterPanel /> : <PrizeRow />,
    label: name,
    meta: isBoss
      ? t("{count, plural, one {# right to win} other {# right to win}}", {
          count: checkpoint.passMark,
        })
      : null,
    title: name,
  };
}

export function CheckpointDuelView() {
  const t = useExtracted();
  const { checkpoint, duel } = useCheckpointScreen();
  const { feedback } = duel.state;
  const { position, question, score, segments, total } = useDuelNumbers();
  const aside = useDuelAside();
  const error = useCheckpointError();
  const name = useChallengeName(checkpoint);
  const isBoss = checkpoint.kind !== "weekly";
  const empty = total === 0;
  const current = Math.min(position + 1, total);
  const label = t("Question {current, number} of {total, number}", { current, total });
  const value = total > 0 ? (score.answered / total) * PERCENT : 0;
  useScreenAtTop(question?.itemId ?? "over");

  const shieldThenQuestions = (
    <>
      <TricksterShield
        beat={getDuelBeat(feedback)}
        broken={score.correct}
        chances={total - checkpoint.passMark + 1}
        className="with-aside:hidden"
        held={score.decision === "lost"}
        label={label}
        misses={score.answered - score.correct}
        segments={checkpoint.passMark}
        value={value}
      />
      <div className="without-aside:hidden">
        <TaskHeaderSegments label={label} segments={segments} value={value} />
      </div>
    </>
  );

  const progress = isBoss ? { bar: shieldThenQuestions } : { label, segments, value };

  return (
    <CheckpointFrame
      aside={empty ? null : aside}
      footer={
        <QuestionActions>
          <DuelAction />
        </QuestionActions>
      }
      footerNote={error}
      headerEnd={<TaskStudyBlockSkipMenu disabled={score.answered > 0} />}
      headerTitle={<TaskHeaderTitle title={name} />}
      progress={empty ? undefined : progress}
    >
      {question && <DuelRecording question={question} />}
      {question && <QuestionCard key={question.itemId} question={question} />}
      {!question && (empty ? <NoVerdictStep /> : <DuelOver />)}
    </CheckpointFrame>
  );
}
