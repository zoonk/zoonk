"use client";

import { BottomBarBandSlot } from "@zoonk/ui/components/bottom-bar-band";
import { useExtracted } from "next-intl";
import { type ComponentType, Fragment } from "react";
import { AnswerFeelContext, useQuestionRunFeel } from "../../_components/answer-feel";
import { QuestionOptionProvider, usePlacedQuestionOption } from "../../_components/question-option";
import { usePreloadSorting } from "../../_components/sortable-list";
import { type TaskSegment } from "../../_components/task-header";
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
  type StudyMomentView,
} from "../session-types";
import { LateSessionStory, usePreloadSessionStory } from "../story/late-session-story";
import { getBlockStoryBeats } from "../story/story-beats";
import { TaskStudyBlockSkipItem, TaskStudyBlockSkipMenu } from "../study-block-skip-menu";
import { useBlockTitle } from "../use-block-copy";
import { useBlockAside } from "./block-aside";
import { BlockFinish, isFinishPhase } from "./block-finish";
import { getBlockTutorItem } from "./block-tutor-item";
import { isWordBoard } from "./is-word-board";
import { type QuestionBlockBodyProps } from "./question-block-body";
import { QuestionBlockClose, QuestionBlockHeader } from "./question-block-header";
import { type QuestionBlockPhase, type QuestionBlockState } from "./question-block-state";
import { useBlockDrill, useDraftAnswer } from "./use-block-question-state";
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
  end,
  exitHref,
  moment,
}: {
  actions: SessionActions;
  buddy?: LearnBuddy | null;
  end?: React.ReactNode;
  exitHref: string;
  moment: StudyMomentView | null;
}) {
  if (!moment) {
    return end;
  }

  return (
    <LateSessionStory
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

/** Null while no question of the bank is on screen, so there's none to report. */
function BlockMenu({
  questionId,
  renderHostMenu,
}: {
  questionId: string | null;
  renderHostMenu?: (questionId: string | null) => React.ReactNode;
}) {
  const t = useExtracted();

  const label = t("Question options");
  const option = usePlacedQuestionOption();

  if (renderHostMenu) {
    return renderHostMenu(questionId);
  }

  if (!questionId) {
    return <TaskStudyBlockSkipMenu label={label}>{option}</TaskStudyBlockSkipMenu>;
  }

  return (
    <ContentFeedbackMenu
      label={label}
      screen="question-block"
      target={{ contentId: questionId, contentKind: "item" }}
    >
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

/** A block's header, its lesson screens and its end. `Body` draws a question asked as it is. */
export function QuestionBlockFrame({
  Body,
  actions,
  buddy,
  detail,
  end,
  exitHref,
  hasNoHelp,
  lessonHref = null,
  renderMenu,
  renderScreen,
  title = null,
  tutor,
}: {
  Body: ComponentType<QuestionBlockBodyProps>;
  actions: SessionActions;
  buddy?: LearnBuddy | null;
  detail: StudyBlockDetail;
  /** The host's own end, for when `finish` answers with no moment to tell. */
  end?: React.ReactNode;
  exitHref: string;
  /** Nobody to ask here: no panel beside the question, and what explains an answer opens over it. */
  hasNoHelp?: boolean;
  lessonHref?: LessonHref | null;
  /** The host's own menu, in place of skipping the block and reporting its question, for the one on screen. */
  renderMenu?: (questionId: string | null) => React.ReactNode;
  /** Without it, a question is asked as it is instead of on its lesson screen. */
  renderScreen?: BlockScreenRenderer;
  /** What the stop these questions are is called; without one they go by what they practice. */
  title?: string | null;
  tutor?: QuestionTutor | null;
}) {
  const t = useExtracted();
  const blockTitle = useBlockTitle();
  const run = useQuestionBlock({ actions, detail });
  usePreloadBaseMaps(detail);
  usePreloadMath(detail);
  usePreloadSorting(detail.questions);
  usePreloadSessionStory();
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

  const isIdea = blockDrill.stage === "idea";

  const aside = useBlockAside({
    hasNoHelp,
    question: isIdea ? null : bankQuestion,
    tutor: item ? tutor : null,
  });

  const screen = `${isIdea}:${run.state.index}`;
  useScreenAtTop(phase.kind === "finished" ? "finished" : screen);

  if (phase.kind === "finished") {
    return (
      <FinishedBlock
        actions={actions}
        buddy={buddy}
        end={end}
        exitHref={exitHref}
        moment={phase.moment}
      />
    );
  }

  const askButton = item && tutor?.button;

  const drawBody = () => {
    if (phase.kind === "finishing") {
      return (
        <BottomBarBandSlot>
          <PendingMoment action={t("Continue")} />
        </BottomBarBandSlot>
      );
    }

    if (isFinishPhase(phase)) {
      return (
        <BottomBarBandSlot>
          <BlockFinish run={run} />
        </BottomBarBandSlot>
      );
    }

    return (
      lessonScreen ?? (
        <Body
          askButton={askButton}
          blockDrill={blockDrill}
          detail={detail}
          draft={draft}
          lessonHref={lessonHref}
          question={question}
          run={run}
        />
      )
    );
  };

  const block = (
    <AnswerFeelContext value={feel}>
      <SessionFrame aside={aside}>
        <QuestionBlockHeader
          close={<QuestionBlockClose href={exitHref} />}
          index={run.state.index}
          menu={
            <BlockMenu
              questionId={isIdea ? null : (bankQuestion?.itemId ?? null)}
              renderHostMenu={renderMenu}
            />
          }
          segments={getQuestionSegments({ detail, state: run.state })}
          title={title ?? blockTitle(detail.block)}
          total={run.total}
        />

        {drawBody()}
      </SessionFrame>
    </AnswerFeelContext>
  );

  const content = <QuestionOptionProvider>{block}</QuestionOptionProvider>;
  // A lesson screen has nothing to ask about here, so the buddy arriving late never redraws one.
  return tutor && !lessonScreen ? tutor.wrap(item, content) : content;
}
