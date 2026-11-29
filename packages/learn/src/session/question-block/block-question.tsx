"use client";

import { MS_PER_SECOND } from "@zoonk/utils/date";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { QuestionDontKnow, QuestionMainAction } from "../../_components/question-actions";
import { QuestionTitle } from "../../_components/question-title";
import { TaskAsideContent } from "../../_components/task-layout";
import { type ListeningQuestions } from "../../listening/listening-stimulus";
import { DrillAnswerNotes } from "../../mistakes/drill/drill-answer-notes";
import { DrillCountdown } from "../../mistakes/drill/drill-countdown";
import { DrillIdeas, DrillNote, DrillStartButton } from "../../mistakes/drill/drill-intro";
import {
  type Drill,
  type LessonHref,
  isIdeaFirst,
  pressesCheck,
} from "../../mistakes/drill/drill-types";
import { initialOrderAnswer } from "../../questions/initial-order-answer";
import { ItemSetStimulus } from "../../questions/item-set-stimulus";
import { ItemSupport } from "../../questions/item-text";
import { useSpokenText } from "../../rich-text/use-spoken-text";
import {
  type StudyAnswerFeedback,
  type StudyBlockDetail,
  type StudyQuestion,
  type StudyQuestionAnswer,
} from "../session-types";
import { PlacementNote } from "./placement-note";
import { type QuestionBlockPhase } from "./question-block-state";
import { QuestionView, drawsOwnTitle } from "./question-view";
import { QuotedSource } from "./quoted-source";
import { type useQuestionBlock } from "./use-question-block";

const NOT_SURE = { dontKnow: true } as const;

type Run = ReturnType<typeof useQuestionBlock>;

type DrillStage = "idea" | "open";

function getOpeningStage({ drill, first }: { drill: Drill | null; first: boolean }): DrillStage {
  return first && isIdeaFirst(drill) ? "idea" : "open";
}

export function useBlockDrill({ detail, index }: { detail: StudyBlockDetail; index: number }) {
  const question = detail.questions[index] ?? null;
  const drill = question?.drill ?? null;
  const first = drill !== null && detail.questions[index - 1]?.mistakeId !== question?.mistakeId;
  const opening = { index, stage: getOpeningStage({ drill, first }), timedOut: false };
  const [state, setState] = useState(opening);
  const current = state.index === index ? state : opening;

  if (state.index !== index) {
    setState(opening);
  }

  return {
    drill,
    first,
    stage: current.stage,
    start: () => setState({ ...current, stage: "open" }),
    timeUp: () => setState({ ...current, timedOut: true }),
    timedOut: current.timedOut,
  };
}

type BlockDrill = ReturnType<typeof useBlockDrill>;

function showsDrillNote({ drill, first }: Pick<BlockDrill, "drill" | "first">): boolean {
  return drill !== null && !isIdeaFirst(drill) && first;
}

export function BlockDrillNotes({
  blockDrill,
  feedback,
  phase,
}: {
  blockDrill: BlockDrill;
  feedback: StudyAnswerFeedback;
  phase: QuestionBlockPhase;
}) {
  const answer = phase.kind === "feedback" ? phase.answer : null;

  return (
    <DrillAnswerNotes
      drill={blockDrill.drill}
      notSure={answer !== null && "dontKnow" in answer}
      timedOut={blockDrill.timedOut}
      trap={feedback.trap}
    />
  );
}

function isSetContinued({ detail, index }: { detail: StudyBlockDetail; index: number }): boolean {
  const set = detail.questions[index]?.set;
  return Boolean(set) && detail.questions[index - 1]?.set?.id === set?.id;
}

function getRecordingQuestions({
  detail,
  question,
}: {
  detail: StudyBlockDetail;
  question: StudyQuestion;
}): ListeningQuestions {
  const onRecording = detail.questions.filter((other) => other.set?.id === question.set?.id);

  return {
    current: onRecording.findIndex((other) => other.itemId === question.itemId),
    prompts: onRecording.map((other) => other.question),
  };
}

/** Keyed by its set, so it keeps playing while the learner answers along, as in the exam. */
function BlockRecording({
  detail,
  phase,
  question,
}: {
  detail: StudyBlockDetail;
  phase: QuestionBlockPhase;
  question: StudyQuestion;
}) {
  if (!question.set?.listening) {
    return null;
  }

  return (
    <TaskAsideContent key={question.set.id}>
      <ItemSetStimulus
        askedIn={detail.block.id}
        practice
        questions={getRecordingQuestions({ detail, question })}
        set={question.set}
        transcript={phase.kind === "feedback" ? phase.feedback.transcript : null}
      />
    </TaskAsideContent>
  );
}

function hasTextStimulus(question: StudyQuestion): boolean {
  return Boolean(question.set) && !question.set?.listening;
}

function QuestionMaterial({
  continued,
  question,
}: {
  continued: boolean;
  question: StudyQuestion;
}) {
  return (
    <>
      {question.set && hasTextStimulus(question) && (
        <TaskAsideContent className="flex flex-col gap-4" key={question.itemId}>
          <ItemSetStimulus continued={continued} set={question.set} />
        </TaskAsideContent>
      )}

      <ItemSupport context={question.context} image={question.image} visual={question.visual} />
    </>
  );
}

function QuestionText({
  continued,
  graded,
  onSkipTestQuestions,
  question,
}: {
  continued: boolean;
  graded: boolean;
  onSkipTestQuestions?: () => Promise<boolean>;
  question: StudyQuestion;
}) {
  return (
    <>
      <PlacementNote onSkipToday={graded ? undefined : onSkipTestQuestions} question={question} />
      <QuotedSource question={question} />
      <QuestionMaterial continued={continued} question={question} />
      {!drawsOwnTitle(question.format) && <QuestionTitle muted={graded} text={question.question} />}
    </>
  );
}

export function useDraftAnswer(index: number, question: StudyQuestion | null) {
  const [draft, setDraft] = useState<{ answer: StudyQuestionAnswer | null; index: number }>({
    answer: null,
    index,
  });

  return {
    answer: (draft.index === index ? draft.answer : null) ?? initialOrderAnswer(question),
    set: (answer: StudyQuestionAnswer | null) => setDraft({ answer, index }),
  };
}

type DraftAnswer = ReturnType<typeof useDraftAnswer>;

export function BlockQuestion({
  blockDrill,
  detail,
  draft,
  lessonHref,
  question,
  run,
}: {
  blockDrill: BlockDrill;
  detail: StudyBlockDetail;
  draft: DraftAnswer;
  lessonHref: LessonHref | null;
  question: StudyQuestion;
  run: Run;
}) {
  const spoken = useSpokenText();
  const { phase } = run.state;
  const { drill, stage } = blockDrill;

  if (drill && stage === "idea") {
    return <DrillIdeas drill={drill} lessonHref={lessonHref} />;
  }

  function timeUp() {
    blockDrill.timeUp();
    const minDurationMs = (drill?.timeLimitSeconds ?? 0) * MS_PER_SECOND;
    void run.submit(NOT_SURE, { minDurationMs, sender: "timer" });
  }

  return (
    <>
      {showsDrillNote(blockDrill) && drill && <DrillNote drill={drill} lessonHref={lessonHref} />}

      {drill?.timeLimitSeconds && phase.kind === "answering" && (
        <DrillCountdown
          key={`clock-${question.itemId}`}
          onTimeUp={timeUp}
          seconds={drill.timeLimitSeconds}
        />
      )}

      <BlockRecording detail={detail} phase={phase} question={question} />

      <section
        aria-label={spoken.blocks(question.question)}
        className="flex flex-col gap-4"
        key={question.itemId}
      >
        <QuestionText
          continued={isSetContinued({ detail, index: run.state.index })}
          graded={phase.kind === "feedback"}
          onSkipTestQuestions={run.skipTestQuestions}
          question={question}
        />
        <QuestionView
          detail={detail}
          order={draft.answer && "order" in draft.answer ? draft.answer.order : undefined}
          onChange={draft.set}
          onSubmit={(answer) => void run.submit(answer)}
          phase={phase}
          question={question}
        />
      </section>
    </>
  );
}

type BlockActionsProps = {
  ask?: React.ReactNode;
  blockDrill: BlockDrill;
  draft: DraftAnswer;
  question: StudyQuestion;
  run: Run;
};

/** A board checked pair by pair sends itself with its last pair, so its action waits as Continue. */
function getMainAction({
  draft,
  question,
  run,
}: BlockActionsProps): React.ComponentProps<typeof QuestionMainAction> {
  const { phase } = run.state;

  if (phase.kind === "feedback") {
    return { action: "continue", onPress: run.next };
  }

  if (phase.kind === "alreadyAnswered") {
    return { action: "continue", onPress: run.refresh };
  }

  return {
    action: question.key ? "continue" : "check",
    busy: phase.kind === "checking" && pressesCheck(phase.sender),
    disabled: phase.kind === "checking" || draft.answer === null,
    onPress: () => (draft.answer ? void run.submit(draft.answer) : undefined),
  };
}

export function BlockQuestionActions(props: BlockActionsProps) {
  const t = useExtracted();

  if (props.blockDrill.stage === "idea") {
    return (
      <>
        <DrillStartButton onStart={props.blockDrill.start} />
        {props.ask}
      </>
    );
  }

  const { drill } = props.blockDrill;
  const { phase } = props.run.state;
  const checking = phase.kind === "checking";
  const asking = phase.kind === "answering" || checking || phase.kind === "answerFailed";
  const noGuessing = drill?.kind === "noGuessing";

  const notSureFits =
    noGuessing ||
    props.question.placement ||
    props.question.format === "typed" ||
    Boolean(props.question.key);

  return (
    <>
      {asking && notSureFits && (
        <QuestionDontKnow
          busy={checking && phase.sender === "notSure"}
          disabled={checking}
          onPress={() => void props.run.submit(NOT_SURE, { sender: "notSure" })}
        >
          {noGuessing && t("I'm not sure")}
        </QuestionDontKnow>
      )}

      <QuestionMainAction {...getMainAction(props)} />

      {props.ask}
    </>
  );
}
