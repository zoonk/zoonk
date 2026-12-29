"use client";

import { BottomBarBandSlot } from "@zoonk/ui/components/bottom-bar-band";
import { useExtracted } from "next-intl";
import { Fragment } from "react";
import { AnswerFeelContext, useQuestionRunFeel } from "../../_components/answer-feel";
import { FinishReady } from "../../_components/finish-ready";
import { QuestionOptionProvider, usePlacedQuestionOption } from "../../_components/question-option";
import { type TaskSegment } from "../../_components/task-header";
import { TaskBody } from "../../_components/task-layout";
import { useScreenAtTop } from "../../_utils/use-screen-at-top";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { ContentFeedbackMenu } from "../../feedback/content-feedback-menu";
import { usePreloadBaseMaps } from "../../maps/base-map-store";
import { type LessonHref } from "../../mistakes/drill/drill-types";
import { type QuestionTutor } from "../../questions/question-tutor";
import { usePreloadMath } from "../../rich-text/use-preload-math";
import { PendingMoment } from "../pending-moment";
import { SessionFrame } from "../session-frame";
import {
  type BlockScreenRenderer,
  type StoryMoment,
  type StudyBlockDetail,
} from "../session-types";
import { SessionStory } from "../story/session-story";
import { getBlockStoryBeats } from "../story/story-beats";
import { TaskStudyBlockSkipItem, TaskStudyBlockSkipMenu } from "../study-block-skip-menu";
import { useBlockTitle } from "../use-block-copy";
import { useBlockAside } from "./block-aside";
import { BlockBar } from "./block-bar";
import { BlockQuestion, useBlockDrill, useDraftAnswer } from "./block-question";
import { getBlockTutorItem } from "./block-tutor-item";
import { isWordBoard } from "./is-word-board";
import { QuestionBlockClose, QuestionBlockHeader } from "./question-block-header";
import { type QuestionBlockPhase, type QuestionBlockState } from "./question-block-state";
import { SwipeScore } from "./swipe-score";
import { type QuestionBlockActions, useQuestionBlock } from "./use-question-block";

function getQuestionSegments({
  detail,
  state,
}: {
  detail: StudyBlockDetail;
  state: QuestionBlockState;
}): TaskSegment[] {
  return detail.questions.map((question, index): TaskSegment => {
    const answer = state.answers[question.itemId] ?? question.answered;

    if (!answer) {
      return index === state.index ? "current" : "ahead";
    }

    if (answer.blank) {
      return "done";
    }

    return answer.isCorrect ? "right" : "wrong";
  });
}

type SessionActions = QuestionBlockActions & {
  continueSession: (moment: StoryMoment) => Promise<boolean>;
};

function FinishedBlock({
  actions,
  buddy,
  exitHref,
  moment,
}: {
  actions: SessionActions;
  buddy?: LearnBuddy | null;
  exitHref: string;
  moment: Extract<QuestionBlockPhase, { kind: "finished" }>["moment"];
}) {
  return (
    <SessionStory
      beats={getBlockStoryBeats(moment)}
      buddy={buddy ?? null}
      exitHref={exitHref}
      moment={moment}
      onContinue={actions.continueSession}
    />
  );
}

/** A blank answer gives no verdict, so its check is quiet. */
function useBlockFeel({ phase }: { phase: QuestionBlockPhase }) {
  const check = phase.kind === "feedback" ? phase : null;

  return useQuestionRunFeel({
    check,
    isCorrect: !check || check.feedback.blank ? null : check.feedback.isCorrect,
  });
}

type VoteTarget = { contentId: string; contentKind: "item" } | null;

function BlockMenu({ target }: { target: VoteTarget }) {
  const t = useExtracted();

  const label = t("Question options");
  const option = usePlacedQuestionOption();

  if (!target) {
    return <TaskStudyBlockSkipMenu label={label}>{option}</TaskStudyBlockSkipMenu>;
  }

  return (
    <ContentFeedbackMenu label={label} screen="question-block" target={target}>
      <TaskStudyBlockSkipItem />
    </ContentFeedbackMenu>
  );
}

function drawLessonScreen({
  renderScreen,
  run: { next, question, screenAnswered, screenUnplayable, state },
}: {
  renderScreen?: BlockScreenRenderer;
  run: ReturnType<typeof useQuestionBlock>;
}) {
  if (
    !renderScreen ||
    !question?.screen ||
    question.itemId === state.plainItemId ||
    state.phase.kind !== "answering"
  ) {
    return null;
  }

  return (
    <Fragment key={question.itemId}>
      {renderScreen({
        itemId: question.itemId,
        onAnswered: screenAnswered,
        onDone: next,
        onUnplayable: screenUnplayable,
        screen: question.screen,
      })}
    </Fragment>
  );
}

export function QuestionBlock({
  actions,
  buddy,
  detail,
  exitHref,
  lessonHref = null,
  renderScreen,
  title = null,
  tutor,
}: {
  actions: SessionActions;
  buddy?: LearnBuddy | null;
  detail: StudyBlockDetail;
  exitHref: string;
  lessonHref?: LessonHref | null;
  /** Without it, a question is asked as it is instead of on its lesson screen. */
  renderScreen?: BlockScreenRenderer;
  /** What the stop these questions are is called; without one they go by what they practice. */
  title?: string | null;
  tutor?: QuestionTutor | null;
}) {
  const blockTitle = useBlockTitle();
  const run = useQuestionBlock({ actions, detail });
  usePreloadBaseMaps(detail);
  usePreloadMath(detail);
  const { phase } = run.state;
  const { question } = run;
  const feel = useBlockFeel({ phase });
  const blockDrill = useBlockDrill({ detail, index: run.state.index });
  const draft = useDraftAnswer(run.state.index);
  const lessonScreen = drawLessonScreen({ renderScreen, run });
  const bankQuestion = question && !lessonScreen && !isWordBoard(question) ? question : null;

  const item = getBlockTutorItem({
    blockDrill,
    detail,
    index: run.state.index,
    phase,
    question: bankQuestion,
  });

  const aside = useBlockAside({
    question: blockDrill.stage === "idea" ? null : bankQuestion,
    tutor: item ? tutor : null,
  });

  const screen = `${blockDrill.stage === "idea"}:${run.state.index}`;
  useScreenAtTop(phase.kind === "finished" ? "finished" : screen);

  if (phase.kind === "finished") {
    return (
      <FinishedBlock actions={actions} buddy={buddy} exitHref={exitHref} moment={phase.moment} />
    );
  }

  const askButton = item && tutor?.button;

  const block = (
    <AnswerFeelContext value={feel}>
      <SessionFrame aside={aside}>
        <QuestionBlockHeader
          close={<QuestionBlockClose href={exitHref} />}
          index={run.state.index}
          menu={
            <BlockMenu
              target={
                blockDrill.stage === "idea" || !bankQuestion
                  ? null
                  : { contentId: bankQuestion.itemId, contentKind: "item" }
              }
            />
          }
          segments={getQuestionSegments({ detail, state: run.state })}
          title={title ?? blockTitle(detail.block)}
          total={run.total}
        />

        {lessonScreen ?? (
          <QuestionBlockBody
            askButton={askButton}
            blockDrill={blockDrill}
            detail={detail}
            draft={draft}
            lessonHref={lessonHref}
            phase={phase}
            question={question}
            run={run}
          />
        )}
      </SessionFrame>
    </AnswerFeelContext>
  );

  const content = <QuestionOptionProvider>{block}</QuestionOptionProvider>;
  return tutor ? tutor.wrap(item, content) : content;
}

function QuestionBlockBody({
  askButton,
  blockDrill,
  detail,
  draft,
  lessonHref,
  phase,
  question,
  run,
}: {
  askButton: React.ReactNode;
  blockDrill: ReturnType<typeof useBlockDrill>;
  detail: StudyBlockDetail;
  draft: ReturnType<typeof useDraftAnswer>;
  lessonHref: LessonHref | null;
  phase: QuestionBlockPhase;
  question: ReturnType<typeof useQuestionBlock>["question"];
  run: ReturnType<typeof useQuestionBlock>;
}) {
  const t = useExtracted();

  if (phase.kind === "finishing") {
    return (
      <BottomBarBandSlot>
        <PendingMoment action={t("Continue")} />
      </BottomBarBandSlot>
    );
  }

  return (
    <BottomBarBandSlot>
      <TaskBody data-slot="question-block">
        {phase.kind === "finishReady" && <FinishReady />}
        {question && <SwipeScore answers={run.state.answers} detail={detail} question={question} />}

        {question && (
          <BlockQuestion
            blockDrill={blockDrill}
            detail={detail}
            draft={draft}
            lessonHref={lessonHref}
            question={question}
            run={run}
          />
        )}
      </TaskBody>

      <BlockBar
        ask={askButton}
        blockDrill={blockDrill}
        detail={detail}
        draft={draft}
        lessonHref={lessonHref}
        question={question}
        run={run}
      />
    </BottomBarBandSlot>
  );
}
