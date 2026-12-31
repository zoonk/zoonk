"use client";

import { toBuildingStep, toListeningStep } from "@zoonk/core/lesson-player/grade-step-answer";
import { useCheckNote } from "@zoonk/learn/_components/check-note";
import {
  MainActionSlot,
  MainActionSlotProvider,
  usePlacedMainActionNote,
  usePlacedSound,
} from "@zoonk/learn/_components/main-action-slot";
import { QuestionActions, QuestionMainAction } from "@zoonk/learn/_components/question-actions";
import { AnswersSaveError } from "@zoonk/learn/_components/save-error";
import { TaskActionBar, TaskBody } from "@zoonk/learn/_components/task-layout";
import { useQuestionClock } from "@zoonk/learn/_utils/use-activity-clock";
import { type LessonPracticeRenderer } from "@zoonk/learn/mistakes/mistake-practice-run";
import {
  type BlockScreenRenderer,
  type ScreenAnswerOutcome,
} from "@zoonk/learn/session/session-types";
import { BottomBarBandSlot } from "@zoonk/ui/components/bottom-bar-band";
import { useEffect, useRef, useState } from "react";
import { getCheckLabel } from "./lesson-player-screen";
import {
  type LessonPlayerAdapters,
  type PlayableLibraryStep,
  type SpokenAnswerOutcome,
} from "./lesson-player-types";
import { LessonPracticeStep } from "./lesson-practice-step";
import { ReturningStepView } from "./steps/returning-step-view";

type PracticeProps = Parameters<LessonPracticeRenderer>[0];
type Answer = NonNullable<PracticeProps["answer"]>;
type Recording = Parameters<NonNullable<PracticeProps["onRecord"]>>[0];

export type BlockScreenActions = {
  answer: (input: {
    answer: Answer;
    durationMs: number;
    itemId: string;
    usedHelp?: boolean;
  }) => Promise<ScreenAnswerOutcome>;
  record: (
    input: Recording & { attemptId: string; stepId: string },
  ) => Promise<SpokenAnswerOutcome>;
  refresh: () => void;
};

type Verdict = { audio?: Blob; result: PracticeProps["result"]; spoken: PracticeProps["spoken"] };

type Phase =
  | { kind: "answering"; selected: Answer | null }
  | { kind: "checking"; selected: Answer | null }
  | { kind: "failed"; retry: () => void; selected: Answer | null }
  | ({ kind: "feedback"; selected: Answer | null } & Verdict);

function BlockScreenAction({
  onCheck,
  onDone,
  phase,
  step,
}: {
  onCheck: (answer: Answer) => void;
  onDone: () => void;
  phase: Phase;
  step: PlayableLibraryStep;
}) {
  if (phase.kind === "feedback") {
    return <QuestionMainAction action="continue" onPress={onDone} />;
  }

  const { selected } = phase;

  return (
    <QuestionMainAction
      action={getCheckLabel(step)}
      busy={phase.kind === "checking"}
      disabled={!selected || phase.kind === "checking"}
      onPress={() => {
        if (phase.kind === "failed") {
          phase.retry();
        } else if (selected) {
          onCheck(selected);
        }
      }}
    />
  );
}

/** Rendered inside the slots' provider: a recording places its note, and a line its sound. */
function BlockScreenBar({
  children,
  failures,
  phase,
}: {
  children: React.ReactNode;
  failures: number;
  phase: Phase;
}) {
  const checkNote = useCheckNote({ checking: phase.kind === "checking" });
  const placedNote = usePlacedMainActionNote();
  const sound = usePlacedSound();

  return (
    <TaskActionBar note={phase.kind === "failed" ? null : (checkNote ?? placedNote)}>
      {phase.kind === "failed" && <AnswersSaveError failures={failures} onRetry={phase.retry} />}
      <QuestionActions>
        {sound}
        <MainActionSlot>{children}</MainActionSlot>
      </QuestionActions>
    </TaskActionBar>
  );
}

/** A learner past their help limit answers a speaking screen without a check that costs any. */
function withoutSpeaking(step: PlayableLibraryStep): PlayableLibraryStep {
  if (step.kind !== "spokenAnswer" || !step.listening) {
    return step;
  }

  const { fromMemory, listening } = step;

  return fromMemory
    ? toBuildingStep({ listening, step, tiles: fromMemory.tiles })
    : toListeningStep({ listening, step });
}

/** A block's take is never held for a dispute: its verdict counts when it's given. */
function noDispute() {
  return null;
}

export function BlockScreen({
  actions,
  itemId,
  onAnswered,
  onDone,
  onUnplayable,
  runCode,
  screen: lesson,
}: Parameters<BlockScreenRenderer>[0] & {
  actions: BlockScreenActions;
  runCode: LessonPlayerAdapters["runCode"];
}) {
  const [refused, setRefused] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "answering", selected: null });
  const [failures, setFailures] = useState(0);
  const [recordIssue, setRecordIssue] = useState<PracticeProps["recordIssue"]>(null);
  const clock = useQuestionClock();
  const activeTake = useRef<string | null>(null);
  const helped = useRef(false);

  useEffect(
    () => () => {
      activeTake.current = null;
    },
    [],
  );

  const step = refused ? withoutSpeaking(lesson.step) : lesson.step;

  const fail = (selected: Answer | null, retry: () => void) => {
    setFailures((count) => count + 1);
    setPhase({ kind: "failed", retry, selected });
  };

  const showVerdict = (
    selected: Answer | null,
    given: { blank: boolean; isCorrect: boolean },
    verdict: Verdict,
  ) => {
    setFailures(0);
    setPhase({ ...verdict, kind: "feedback", selected });
    onAnswered(given);
  };

  const check = async (answer: Answer) => {
    setPhase({ kind: "checking", selected: answer });

    const outcome = await actions
      .answer({
        answer,
        durationMs: clock.durationMs(),
        itemId,
        ...(helped.current && { usedHelp: true }),
      })
      .catch(() => ({ status: "failed" as const }));

    if (outcome.status === "answered") {
      const { result } = outcome;
      const given = { blank: !result.checked, isCorrect: result.isCorrect };
      showVerdict(answer, given, { result, spoken: undefined });
    } else if (outcome.status === "failed") {
      fail(answer, () => void check(answer));
    } else {
      actions.refresh();
    }
  };

  const record = async (recording: Recording, attemptId = crypto.randomUUID()) => {
    activeTake.current = attemptId;
    const said = { kind: "spokenAnswer" as const, text: "" };
    setRecordIssue(null);
    setPhase({ kind: "checking", selected: said });

    const outcome = await actions
      .record({ ...recording, attemptId, stepId: lesson.step.id })
      .catch(() => ({ status: "failed" as const }));

    if (activeTake.current !== attemptId) {
      return;
    }

    activeTake.current = null;

    if (outcome.status === "graded") {
      showVerdict(
        said,
        { blank: false, isCorrect: outcome.grade.isCorrect },
        {
          audio: outcome.grade.wordsToPractice.some((word) => word.takeClip)
            ? recording.audio
            : undefined,
          result: null,
          spoken: outcome.grade,
        },
      );
    } else if (outcome.status === "limitReached" || outcome.status === "signUpRequired") {
      if (withoutSpeaking(lesson.step) === lesson.step) {
        onUnplayable();
        return;
      }

      setRefused(true);
      setPhase({ kind: "answering", selected: null });
    } else if (outcome.status === "missedStart" || outcome.status === "noSpeech") {
      setRecordIssue(outcome);
      setPhase({ kind: "answering", selected: null });
    } else {
      fail(null, () => void record(recording, attemptId));
    }
  };

  const feedback = phase.kind === "feedback" ? phase : null;

  const mainAction = (
    <BlockScreenAction
      onCheck={(answer) => void check(answer)}
      onDone={onDone}
      phase={phase}
      step={step}
    />
  );

  return (
    <MainActionSlotProvider>
      <BottomBarBandSlot>
        <TaskBody className="pb-6">
          <LessonPracticeStep
            StepView={ReturningStepView}
            answer={phase.selected}
            disabled={phase.kind === "checking"}
            dispute={null}
            explainBar={mainAction}
            lesson={{ ...lesson, step }}
            notes={null}
            onAnswer={(answer) => setPhase({ kind: "answering", selected: answer })}
            onCheck={(answer) => void check(answer)}
            onContinue={onDone}
            onDispute={noDispute}
            onDontKnow={() => void check({ dontKnow: true })}
            onHintShown={() => {
              helped.current = true;
            }}
            onRecord={(recording) => void record(recording)}
            onUnplayable={onUnplayable}
            recordIssue={recordIssue}
            result={feedback?.result ?? null}
            runCode={runCode}
            takeAudio={feedback?.audio}
            spoken={feedback?.spoken}
            spokenTakes={undefined}
            verdictEnd={null}
          />
        </TaskBody>

        <BlockScreenBar failures={failures} phase={phase}>
          {mainAction}
        </BlockScreenBar>
      </BottomBarBandSlot>
    </MainActionSlotProvider>
  );
}
