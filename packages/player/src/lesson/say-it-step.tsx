"use client";

import { toListeningStep } from "@zoonk/core/lesson-player/grade-step-answer";
import { type SayItListeningReason } from "@zoonk/core/sessions/say-it-contract";
import { useCheckNote } from "@zoonk/learn/_components/check-note";
import {
  MainActionSlot,
  MainActionSlotProvider,
  usePlacedMainActionNote,
} from "@zoonk/learn/_components/main-action-slot";
import { QuestionActions, QuestionMainAction } from "@zoonk/learn/_components/question-actions";
import { AnswersSaveError } from "@zoonk/learn/_components/save-error";
import { TaskActionBar, TaskBody } from "@zoonk/learn/_components/task-layout";
import { type LessonPracticeRenderer } from "@zoonk/learn/mistakes/mistake-practice-run";
import { type SayItListenOutcome, type StudySayIt } from "@zoonk/learn/session/session-types";
import { BottomBarBandSlot } from "@zoonk/ui/components/bottom-bar-band";
import { useEffect, useRef, useState } from "react";
import { type LessonPlayerAdapters, type SpokenAnswerOutcome } from "./lesson-player-types";
import { LessonPracticeStep } from "./lesson-practice-step";
import { CANT_TALK_TODAY, useTodayChoice } from "./use-today-choice";

type PracticeProps = Parameters<LessonPracticeRenderer>[0];
type Answer = NonNullable<PracticeProps["answer"]>;
type Recording = Parameters<NonNullable<PracticeProps["onRecord"]>>[0];

export type SayItActions = {
  listen: (input: {
    answer: Answer;
    attemptId: string;
    durationMs: number;
    reason: SayItListeningReason;
    stepId: string;
  }) => Promise<SayItListenOutcome>;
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
  | ({ isCorrect: boolean; kind: "feedback"; selected: Answer | null } & Verdict);

function SayItMainAction({
  onCheck,
  onDone,
  phase,
}: {
  onCheck: (answer: Answer) => void;
  onDone: (answer: { isCorrect: boolean }) => void;
  phase: Phase;
}) {
  if (phase.kind === "feedback") {
    return (
      <QuestionMainAction
        action="continue"
        onPress={() => onDone({ isCorrect: phase.isCorrect })}
      />
    );
  }

  const { selected } = phase;

  return (
    <QuestionMainAction
      action="check"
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

function getElapsedMs(since: number): number {
  return Math.round(performance.now() - since);
}

function getListeningReason({
  cantTalk,
  refused,
}: {
  cantTalk: boolean;
  refused: boolean;
}): SayItListeningReason {
  if (refused) {
    return "helpRefused";
  }

  return cantTalk ? "cantTalk" : "noMicrophone";
}

/** A say-it's take is never held for a dispute: its verdict counts when it's given. */
function noDispute() {
  return null;
}

export function SayItStep({
  actions,
  onDone,
  runCode,
  sayIt,
}: {
  actions: SayItActions;
  onDone: (answer: { isCorrect: boolean }) => void;
  runCode: LessonPlayerAdapters["runCode"];
  sayIt: StudySayIt;
}) {
  const { lesson } = sayIt;
  const [cantTalk] = useTodayChoice(CANT_TALK_TODAY);
  const [refused, setRefused] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "answering", selected: null });
  const [failures, setFailures] = useState(0);
  const [recordIssue, setRecordIssue] = useState<PracticeProps["recordIssue"]>(null);
  const shownAt = useRef(0);
  const activeTake = useRef<string | null>(null);
  const checkNote = useCheckNote({ checking: phase.kind === "checking" });
  const placedNote = usePlacedMainActionNote();

  useEffect(() => {
    shownAt.current = performance.now();

    return () => {
      activeTake.current = null;
    };
  }, []);

  const { listening } = lesson.step;

  const step =
    refused && listening ? toListeningStep({ listening, step: lesson.step }) : lesson.step;

  const fail = (selected: Answer | null, retry: () => void) => {
    setFailures((count) => count + 1);
    setPhase({ kind: "failed", retry, selected });
  };

  const showVerdict = (selected: Answer | null, isCorrect: boolean, verdict: Verdict) => {
    setFailures(0);
    setPhase({ ...verdict, isCorrect, kind: "feedback", selected });
  };

  const check = async (answer: Answer, attemptId = crypto.randomUUID()) => {
    setPhase({ kind: "checking", selected: answer });

    const outcome = await actions
      .listen({
        answer,
        attemptId,
        durationMs: getElapsedMs(shownAt.current),
        reason: getListeningReason({ cantTalk, refused }),
        stepId: lesson.step.id,
      })
      .catch(() => ({ status: "failed" as const }));

    if (outcome.status === "answered") {
      showVerdict(answer, outcome.result.isCorrect, { result: outcome.result, spoken: undefined });
    } else if (outcome.status === "failed") {
      fail(answer, () => void check(answer, attemptId));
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
      showVerdict(said, outcome.grade.isCorrect, {
        audio: outcome.grade.wordsToPractice.some((word) => word.takeClip)
          ? recording.audio
          : undefined,
        result: null,
        spoken: outcome.grade,
      });
    } else if (outcome.status === "limitReached" || outcome.status === "signUpRequired") {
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
    <SayItMainAction onCheck={(answer) => void check(answer)} onDone={onDone} phase={phase} />
  );

  return (
    <MainActionSlotProvider>
      <BottomBarBandSlot>
        <TaskBody className="pb-6">
          <LessonPracticeStep
            answer={phase.selected}
            disabled={phase.kind === "checking"}
            dispute={null}
            explainBar={mainAction}
            lesson={{ ...lesson, step }}
            notes={null}
            onAnswer={(answer) => setPhase({ kind: "answering", selected: answer })}
            onCheck={(answer) => void check(answer)}
            onContinue={() => onDone({ isCorrect: feedback?.isCorrect ?? false })}
            onDispute={noDispute}
            onDontKnow={() => setPhase({ kind: "answering", selected: null })}
            onRecord={(recording) => void record(recording)}
            recordIssue={recordIssue}
            result={feedback?.result ?? null}
            runCode={runCode}
            sayItAudio={feedback?.audio}
            spoken={feedback?.spoken}
            spokenTakes={undefined}
            verdictEnd={null}
          />
        </TaskBody>

        <TaskActionBar note={phase.kind === "failed" ? null : (checkNote ?? placedNote)}>
          {phase.kind === "failed" && (
            <AnswersSaveError failures={failures} onRetry={phase.retry} />
          )}
          <QuestionActions>
            <MainActionSlot>{mainAction}</MainActionSlot>
          </QuestionActions>
        </TaskActionBar>
      </BottomBarBandSlot>
    </MainActionSlotProvider>
  );
}
