"use client";

import { isDictation } from "@zoonk/core/lesson-player/playable-lesson";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { type ComponentProps, Suspense, useEffect } from "react";
import { QuestionSkeleton, TaskBody } from "../../_components/task-layout";
import { type StudyBlockDetail } from "../session-types";
import { type QuestionBlockProps } from "./question-block";
import { type QuestionBlockBodyProps } from "./question-block-body";
import { QuestionBlockFrame } from "./question-block-frame";

const questionBody = createOnDemand(() => import("./question-block-body"));

function LoadedBody(props: QuestionBlockBodyProps) {
  const { QuestionBlockBody } = questionBody.useRequiredModule();
  return <QuestionBlockBody {...props} />;
}

function LateBody(props: ComponentProps<typeof LoadedBody>) {
  return (
    <Suspense
      fallback={
        <TaskBody aria-busy="true">
          <QuestionSkeleton />
        </TaskBody>
      }
    >
      <LoadedBody {...props} />
    </Suspense>
  );
}

/**
 * Whether a question can come up as it is: it has no lesson screen, or its screen is only heard and
 * the learner may say they can't listen today.
 */
export function mayAskPlainly({ questions }: StudyBlockDetail): boolean {
  return questions.some(
    ({ answered, screen }) => answered === null && (!screen || isDictation(screen.step)),
  );
}

/** A block that opens on a lesson screen: the code for a plain question loads once that's up. */
export function ScreenBlock(props: QuestionBlockProps) {
  const asksPlainly = mayAskPlainly(props.detail);

  useEffect(() => {
    if (asksPlainly) {
      void questionBody.load();
    }
  }, [asksPlainly]);

  return <QuestionBlockFrame {...props} Body={LateBody} />;
}
