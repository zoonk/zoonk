"use client";

import { getStepSampleAnswer } from "@zoonk/core/lesson-player/grade-step-answer";
import { MainActionInBar } from "@zoonk/learn/_components/main-action-slot";
import { QuestionMainAction } from "@zoonk/learn/_components/question-actions";
import { VerdictExplain, VerdictExplainPanel } from "@zoonk/learn/_components/verdict-explain";
import { type LessonPracticeRenderer } from "@zoonk/learn/mistakes/mistake-practice-run";
import { isDisputed } from "@zoonk/learn/speech/spoken-dispute";
import { BottomBarBand } from "@zoonk/ui/components/bottom-bar-band";
import { useMemo, useState } from "react";
import { LessonPicturesProvider } from "./_components/lesson-pictures";
import { fromServerCheck, fromSpokenGrade } from "./_utils/lesson-results";
import { hasWordBank } from "./_utils/lesson-steps";
import { BoardMissesContext } from "./feedback/board-misses";
import { LessonExplain, useExplains } from "./feedback/lesson-explain";
import { LessonSpokenWords } from "./feedback/lesson-spoken-words";
import {
  LessonVerdict,
  type ShownVerdict,
  getVerdictTone,
  useShownVerdict,
} from "./feedback/lesson-verdict";
import { useRunPrimary } from "./lesson-action-bar";
import {
  type LessonPlayerActions,
  LessonPlayerConfigContext,
  LessonPlayerRuntimeContext,
  useLessonPlayer,
} from "./lesson-player-context";
import { LessonInteractionProvider } from "./lesson-player-interaction";
import { getLessonScreen } from "./lesson-player-screen";
import { type LessonPlayerState, createInitialState } from "./lesson-player-state";
import {
  type LessonPlayerAdapters,
  type LessonPlayerAnswer,
  type LessonStepResult,
  type PlayableLibraryStep,
} from "./lesson-player-types";
import { LessonPrompt } from "./lesson-prompt";
import { LessonStepView } from "./steps/lesson-step-view";
import { NO_EXAMPLE_LINES } from "./use-example-lines";

type Props = Parameters<LessonPracticeRenderer>[0] & Pick<LessonPlayerAdapters, "runCode">;

function idle() {
  return null;
}

const NO_ADAPTERS: LessonPlayerAdapters = {
  checkStep: async () => ({ status: "refused" }),
  completeLesson: async () => ({ status: "failed" }),
  startLesson: async () => ({ reason: "notFound" }),
};

function PlainLink({ children, ...props }: React.ComponentProps<"a">) {
  return <a {...props}>{children}</a>;
}

/**
 * A replay comes from the notebook, so its miss is never newly saved there: the notebook marks the
 * verdict itself (`verdictEnd`).
 */
function getPracticeResult({ answer, dispute, lesson, result, spoken }: Props) {
  if (spoken) {
    const heard = fromSpokenGrade({ audio: null, grade: spoken, step: lesson.step });
    return { ...heard, ...result, dispute, disputed: isDisputed(dispute), savedMistake: false };
  }

  if (!result) {
    return null;
  }

  const words = answer && "arrangedWords" in answer ? answer.arrangedWords.join(" ") : null;
  const answerText = answer && "text" in answer ? answer.text : words;
  return { ...fromServerCheck({ answerText, result }), savedMistake: false };
}

function getPhase({
  disabled,
  graded,
}: {
  disabled: boolean;
  graded: boolean;
}): LessonPlayerState["phase"] {
  if (graded) {
    return "feedback";
  }

  return disabled ? "checking" : "playing";
}

function ChallengePracticeAction() {
  const { primary } = useLessonPlayer().screen;
  const runPrimary = useRunPrimary();

  if (!primary) {
    return null;
  }

  return (
    <MainActionInBar>
      <QuestionMainAction
        action={primary.label}
        busy={primary.busy}
        disabled={primary.disabled}
        id="challenge-practice-action"
        onPress={runPrimary}
      />
    </MainActionInBar>
  );
}

type Notebook = Pick<Props, "explainBar" | "notes" | "verdictEnd">;

/**
 * The notebook's task owns its bar, so the lesson's verdict is placed in that bar's band from here,
 * where the lesson's own state is, and Explain opens with the notebook's row of actions as its foot.
 */
function PracticeVerdict({
  boardMisses,
  explainBar,
  notes,
  shown,
  verdictEnd,
}: Notebook & { boardMisses: React.ReactNode; shown: ShownVerdict }) {
  const lessonExplains = useExplains({ boardMisses, shown });

  const explains = lessonExplains || (notes !== null && !shown.result.disputed);

  return (
    <VerdictExplain>
      <BottomBarBand arrives tone={getVerdictTone(shown)}>
        <LessonVerdict end={verdictEnd} explains={explains} shown={shown} />
      </BottomBarBand>

      {explains && (
        <VerdictExplainPanel bar={explainBar}>
          <LessonExplain boardMisses={boardMisses} shown={shown} />
          {notes}
        </VerdictExplainPanel>
      )}
    </VerdictExplain>
  );
}

/** With no answer the notebook can't tell whether this device asked for speech or a translation. */
function usePracticeVerdict(): ShownVerdict | null {
  const shown = useShownVerdict();

  if (!shown || shown.answer || shown.result.heard) {
    return shown;
  }

  const { result, step } = shown;

  if (step.kind !== "spokenAnswer" && !hasWordBank(step)) {
    return shown;
  }

  const correctAnswer = getStepSampleAnswer(step) ?? result.correctAnswer;

  return correctAnswer
    ? { ...shown, result: { ...result, answerText: null, checked: false, correctAnswer } }
    : shown;
}

function PracticeStepScreen({
  disabled,
  graded,
  notebook,
  onAnswer,
  selected,
  step,
}: {
  disabled: boolean;
  graded: LessonStepResult | null;
  notebook: Notebook;
  onAnswer: (answer: LessonPlayerAnswer | null) => void;
  selected: LessonPlayerAnswer | undefined;
  step: PlayableLibraryStep;
}) {
  const [boardMisses, setBoardMisses] = useState<React.ReactNode>(null);
  const verdict = usePracticeVerdict();
  const reveal = verdict && !verdict.answer && hasWordBank(verdict.step);

  return (
    <>
      <BoardMissesContext value={setBoardMisses}>
        <LessonStepView
          answer={selected}
          isLocked={disabled || graded !== null}
          key={reveal ? "revealed" : "answer"}
          onAnswer={onAnswer}
          result={verdict?.result ?? graded ?? undefined}
          step={step}
        />
      </BoardMissesContext>
      {step.kind === "challenge" && !graded && <ChallengePracticeAction />}
      {graded?.heard && step.kind === "spokenAnswer" && !graded.disputed && (
        <LessonSpokenWords heard={graded.heard} language={step.content.language} />
      )}
      {verdict && <PracticeVerdict {...notebook} boardMisses={boardMisses} shown={verdict} />}
    </>
  );
}

/** The notebook controls saving and progression; these are the lesson's original answer controls. */
export function LessonPracticeStep(props: Props) {
  const {
    answer,
    disabled,
    explainBar,
    lesson,
    notes,
    onAnswer,
    onDispute,
    onDontKnow,
    onCheck,
    onRecord,
    recordIssue,
    runCode,
    spokenTakes,
    verdictEnd,
  } = props;

  const { step } = lesson;
  const [shown, setShown] = useState(0);
  const selected = answer && "kind" in answer ? answer : undefined;

  const graded = getPracticeResult(props);

  const initial = useMemo(
    () => createInitialState({ hasMap: false, id: lesson.lessonId, steps: [step] }),
    [lesson.lessonId, step],
  );

  const state: LessonPlayerState = {
    ...initial,
    answers: selected ? { [step.id]: selected } : {},
    checkIssue: recordIssue,
    phase: getPhase({ disabled, graded: graded !== null }),
    results: graded ? { [step.id]: graded } : {},
    revealed: { [step.id]: shown },
  };

  const screen = { ...getLessonScreen(state), canExplainFirst: false };

  const actions: LessonPlayerActions = {
    check: () => {
      if (selected) {
        onCheck(selected);
      }
    },
    continue: () => {
      if (graded) {
        props.onContinue();
      } else {
        setShown(shown + 1);
      }
    },
    disputeSpokenAnswer: onDispute,
    dontKnow: onDontKnow,
    engage: idle,
    explainFirst: idle,
    goBack: idle,
    knowThis: idle,
    restoreSkipped: idle,
    retryCompletion: idle,
    retryStart: idle,
    selectAnswer: (_id, next) => {
      if (!next || next.kind !== "hook") {
        onAnswer(next);
      }
    },
    skipSpeaking: idle,
    skipSteps: idle,
    skipWriting: onDontKnow,
    startRecording: idle,
    submitSpokenAnswer: onRecord ?? idle,
    tryAgain: idle,
  };

  function select(next: LessonPlayerAnswer | null) {
    if (!next || next.kind !== "hook") {
      onAnswer(next);
    }
  }

  return (
    <LessonPlayerConfigContext
      value={{
        adapters: { ...NO_ADAPTERS, runCode, spokenTakes },
        canRecordSpokenAnswer: Boolean(onRecord),
        challengeTeam: null,
        exampleLines: NO_EXAMPLE_LINES,
        lesson: {
          id: lesson.lessonId,
          language: lesson.language,
          readingScript: null,
          scriptChoices: [],
          summary: null,
          targetLanguage: lesson.targetLanguage,
          title: "",
        },
        linkComponent: PlainLink,
        outline: false,
        routes: {
          exit: "/mistakes",
          exitTo: null,
          mistakes: "/mistakes",
          nextLesson: null,
          seePlan: () => "/plan",
          signUp: "/login",
          upgrade: "/plus",
        },
        setSoundsEnabled: idle,
        showWritingAlternatives: false,
        slots: {},
        soundsEnabled: false,
        track: idle,
      }}
    >
      <LessonPlayerRuntimeContext value={{ actions, played: state, screen, state }}>
        <LessonInteractionProvider>
          <LessonPicturesProvider
            getLessonPictures={undefined}
            onPicturesLost={idle}
            steps={[step]}
          >
            <LessonPrompt step={step}>
              <PracticeStepScreen
                disabled={disabled}
                graded={graded}
                notebook={{ explainBar, notes, verdictEnd }}
                onAnswer={select}
                selected={selected}
                step={step}
              />
            </LessonPrompt>
          </LessonPicturesProvider>
        </LessonInteractionProvider>
      </LessonPlayerRuntimeContext>
    </LessonPlayerConfigContext>
  );
}
