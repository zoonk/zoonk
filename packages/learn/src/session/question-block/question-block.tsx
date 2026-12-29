"use client";

import { BottomBarBandSlot } from "@zoonk/ui/components/bottom-bar-band";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { AnswerFeelContext, useQuestionRunFeel } from "../../_components/answer-feel";
import { FinishReady } from "../../_components/finish-ready";
import { QuestionOptionProvider, usePlacedQuestionOption } from "../../_components/question-option";
import { usePreloadSorting } from "../../_components/sortable-list";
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
  type SayItRenderer,
  type StoryMoment,
  type StudyBlockDetail,
  type StudyMomentView,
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
import {
  type QuestionBlockPhase,
  type QuestionBlockState,
  type SayItSlot,
  countSlots,
} from "./question-block-state";
import { getSayItRun } from "./say-it-run";
import { SwipeScore } from "./swipe-score";
import { type QuestionBlockActions, useQuestionBlock } from "./use-question-block";

function getQuestionSegments({
  detail,
  sayIt,
  state,
}: {
  detail: StudyBlockDetail;
  sayIt: SayItSlot | null;
  state: QuestionBlockState;
}): TaskSegment[] {
  return Array.from({ length: countSlots(detail, sayIt) }, (_, index): TaskSegment => {
    const question = detail.questions[index] ?? null;
    const said = state.saidIt ?? detail.sayIt?.answered ?? null;
    const answer = question ? (state.answers[question.itemId] ?? question.answered) : said;

    if (!answer) {
      return index === state.index ? "current" : "ahead";
    }

    if ("blank" in answer && answer.blank) {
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

/** Once this device can't say the block's say-it, it stays its questions: a say-it never comes back mid-block. */
function useStaysOff(on: boolean): boolean {
  const [off, setOff] = useState(!on);

  if (!on && !off) {
    setOff(true);
  }

  return on && !off;
}

export function QuestionBlock({
  actions,
  buddy,
  detail: given,
  exitHref,
  end,
  hasNoHelp,
  lessonHref = null,
  renderMenu,
  renderSayIt,
  title = null,
  tutor,
}: {
  actions: SessionActions;
  buddy?: LearnBuddy | null;
  detail: StudyBlockDetail;
  exitHref: string;
  /** The host's own end, for when `finish` answers with no moment to tell. */
  end?: React.ReactNode;
  /** Nobody to ask here: no panel beside the question, and what explains an answer opens over it. */
  hasNoHelp?: boolean;
  lessonHref?: LessonHref | null;
  /** The host's own menu, in place of skipping the block and reporting its question, for the one on screen. */
  renderMenu?: (questionId: string | null) => React.ReactNode;
  renderSayIt?: SayItRenderer;
  /** What the stop these questions are is called; without one they go by what they practice. */
  title?: string | null;
  tutor?: QuestionTutor | null;
}) {
  const blockTitle = useBlockTitle();
  const offersSayIt = useStaysOff(Boolean(renderSayIt));
  const { detail, sayIt } = getSayItRun({ canSayIt: offersSayIt, detail: given });
  const run = useQuestionBlock({ actions, detail, sayIt });
  usePreloadBaseMaps(detail);
  usePreloadMath(detail);
  usePreloadSorting(detail.questions);
  const { phase } = run.state;
  const { question } = run;
  const feel = useBlockFeel({ phase });
  const blockDrill = useBlockDrill({ detail, index: run.state.index });
  const draft = useDraftAnswer(run.state.index);
  const bankQuestion = question && !isWordBoard(question) ? question : null;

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
          segments={getQuestionSegments({ detail, sayIt, state: run.state })}
          title={title ?? blockTitle(detail.block)}
          total={run.total}
        />

        {run.sayingIt && offersSayIt && renderSayIt && given.sayIt ? (
          renderSayIt({ onDone: run.saidIt, sayIt: given.sayIt })
        ) : (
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
