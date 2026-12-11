"use client";

import { LevelResult } from "@zoonk/learn/language/level-test/level-test-results";
import { MockReview } from "@zoonk/learn/mock/mock-review";
import { TestOutRun } from "@zoonk/learn/questions/test-out-run";
import {
  type DemoLevelStory,
  type DemoReviewStory,
  type DemoTestOutStory,
} from "./demo-practice-story";

const unsaved = () => Promise.resolve(false);

/** The level test's result as it ends: the levels found and what the plan skips for them. */
export function DemoLevel({ level }: { level: DemoLevelStory }) {
  return (
    <div data-still-detail>
      <LevelResult
        failed={false}
        onDone={() => null}
        onStartLesson={() => null}
        onTestOut={() => null}
        onUndo={unsaved}
        onboarding={false}
        pressed={null}
        result={level.result}
        targetLanguage={level.targetLanguage}
        testOutLevel={null}
      />
    </div>
  );
}

/** A mock's questions to go over, as its result lists them. */
export function DemoMockReview({ review }: { review: DemoReviewStory }) {
  return (
    <div className="pt-2 pb-8" data-still-detail>
      <MockReview review={review.review} sections={review.sections} trueFalseLabels="trueFalse" />
    </div>
  );
}

/** A test-out's result: the lessons of a part the learner already knew, skipped. */
export function DemoTestOut({ testOut }: { testOut: DemoTestOutStory }) {
  return (
    <div data-still-detail="[data-slot=step-card]" data-still-top="[data-slot=step-card] *">
      <TestOutRun
        closeHref="/"
        onAnswer={unsaved}
        onFinish={() => Promise.resolve(null)}
        onUndo={unsaved}
        recorded={testOut}
        test={null}
        title=""
      />
    </div>
  );
}
