"use client";

import { BottomBarBandSlot } from "@zoonk/ui/components/bottom-bar-band";
import { TaskBody } from "../../_components/task-layout";
import { type LessonHref } from "../../mistakes/drill/drill-types";
import { type StudyBlockDetail } from "../session-types";
import { BlockBar } from "./block-bar";
import { BlockQuestion } from "./block-question";
import { SwipeScore } from "./swipe-score";
import { type useBlockDrill, type useDraftAnswer } from "./use-block-question-state";
import { type useQuestionBlock } from "./use-question-block";

export type QuestionBlockBodyProps = {
  askButton: React.ReactNode;
  blockDrill: ReturnType<typeof useBlockDrill>;
  detail: StudyBlockDetail;
  draft: ReturnType<typeof useDraftAnswer>;
  lessonHref: LessonHref | null;
  question: ReturnType<typeof useQuestionBlock>["question"];
  run: ReturnType<typeof useQuestionBlock>;
};

/** A question asked as it is. */
export function QuestionBlockBody({
  askButton,
  blockDrill,
  detail,
  draft,
  lessonHref,
  question,
  run,
}: QuestionBlockBodyProps) {
  return (
    <BottomBarBandSlot>
      <TaskBody data-slot="question-block">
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
