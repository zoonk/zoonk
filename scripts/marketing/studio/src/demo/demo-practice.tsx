"use client";

import {
  type ContentFeedbackAdapters,
  ContentFeedbackProvider,
} from "@zoonk/learn/feedback/content-feedback-provider";
import { LevelResult } from "@zoonk/learn/language/level-test/level-test-results";
import { MockReview } from "@zoonk/learn/mock/mock-review";
import { OnboardingPage, OnboardingTask } from "@zoonk/learn/onboarding/onboarding-frame";
import { TestOutRun } from "@zoonk/learn/questions/test-out-run";
import {
  type DemoLevelStory,
  type DemoReviewStory,
  type DemoTestOutStory,
} from "./demo-practice-story";

const unsaved = () => Promise.resolve(false);

const feedback: ContentFeedbackAdapters = {
  getViewerEmail: () => Promise.resolve(null),
  platform: "web",
  sendMessage: unsaved,
};

/** The level test's result as it ends: the levels found and what the plan skips for them. */
export function DemoLevel({ back, level }: { back: string; level: DemoLevelStory }) {
  return (
    <OnboardingPage backHref={back}>
      <OnboardingTask>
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
      </OnboardingTask>
    </OnboardingPage>
  );
}

/** A mock's questions to go over, as its result lists them. */
export function DemoMockReview({ review }: { review: DemoReviewStory }) {
  return (
    <div className="pt-2 pb-8">
      <ContentFeedbackProvider adapters={feedback}>
        <MockReview
          opensOn="unsure"
          review={review.review}
          sections={review.sections}
          trueFalseLabels="trueFalse"
        />
      </ContentFeedbackProvider>
    </div>
  );
}

/** A test-out's result: the lessons of a part the learner already knew, skipped. */
export function DemoTestOut({ back, testOut }: { back: string; testOut: DemoTestOutStory }) {
  return (
    <div>
      <TestOutRun
        closeHref={back}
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
