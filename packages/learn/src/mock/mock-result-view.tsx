"use client";

import { type MockResult } from "@zoonk/core/exams/mocks/mock-contract";
import { useExtracted } from "next-intl";
import { StepCard } from "../_components/step-card";
import { Steps, type StepsItem } from "../_components/steps";
import { TaskAsideSection } from "../_components/task-layout";
import { hasShareMoved } from "../_utils/share-moved";
import { DayMoment } from "../session/day-moment";
import { getCeremonyMoment } from "../session/moment-ceremony";
import { type TaskFrameAside } from "../shell/task-frame";
import { useMockScreen } from "./mock-context";
import { useMockTitle } from "./mock-labels";
import { MockResultActions, MockResultContinue } from "./mock-result-actions";
import { MockResultAnswers, hasAnswerCounts } from "./mock-result-answers";
import { MockResultBreakdown, hasBreakdown } from "./mock-result-breakdown";
import { MockResultDetails } from "./mock-result-details";
import { useEssayItems } from "./mock-result-essays";
import {
  MockMovedTopics,
  MockPlanAccept,
  MockPlanChange,
  MockPlanDecline,
  MockPlanStep,
  type PlanChange,
  hasPlanChange,
  usePlanChange,
} from "./mock-result-plan";
import { useMissedMinimum } from "./mock-result-points";
import { PreparationMeter, PreparationReadout } from "./mock-result-preparation";
import { ScoreHeading } from "./mock-result-score";
import { ResultSection } from "./mock-result-section";
import { useSpeakingItems } from "./mock-result-speaking";
import { type MockResultPart, getResultAsideParts, getResultSteps } from "./mock-result-steps";
import { MockReview } from "./mock-review";
import { useMockVerdict } from "./use-mock-verdict";

function MockDayMoment() {
  const { buddy, runner } = useMockScreen();
  const { ceremony, missionMoment, reached } = runner.view;

  return (
    <DayMoment buddy={buddy} ceremony={ceremony} missionMoment={missionMoment} reached={reached} />
  );
}

function hasSummary(result: MockResult): boolean {
  return hasAnswerCounts(result) || hasBreakdown(result);
}

/** What supports the number: how the answers went and where each subject sits. */
function MockResultSummary({ result }: { result: MockResult }) {
  const t = useExtracted();

  return (
    <>
      {hasAnswerCounts(result) && (
        <ResultSection title={t("Answers")}>
          <MockResultAnswers result={result} />
        </ResultSection>
      )}
      {hasBreakdown(result) && <MockResultBreakdown result={result} />}
    </>
  );
}

/** The questions to go over: under the score on a phone, beside it on a wide screen. */
function ResultReview() {
  const { runner } = useMockScreen();

  return (
    <MockReview
      review={runner.view.review}
      sections={runner.view.sections}
      trueFalseLabels={runner.view.trueFalseLabels}
    />
  );
}

function ScoreStep({ result }: { result: MockResult }) {
  const { runner } = useMockScreen();
  const missed = useMissedMinimum(result.points);
  const verdict = useMockVerdict({ result, verdict: runner.view.verdict });

  return (
    <StepCard className="gap-8">
      <div className="flex w-full flex-col items-start gap-6">
        <ScoreHeading result={result} />

        {!missed && verdict && (
          <p className="text-reading font-medium" data-slot="mock-verdict">
            {verdict}
          </p>
        )}

        {/* A miss's headline isn't followed by a celebration; the day's summary still shows the belt. */}
        {!missed && <MockDayMoment />}
      </div>

      {hasSummary(result) && (
        <div className="flex w-full flex-col gap-8" data-slot="mock-summary">
          <MockResultSummary result={result} />
        </div>
      )}

      <div className="with-aside:hidden w-full">
        <ResultReview />
      </div>
    </StepCard>
  );
}

function useResultAside({
  change,
  has,
  preparation,
  result,
}: {
  change: PlanChange;
  has: Record<MockResultPart, boolean>;
  preparation: MockResult["preparation"];
  result: MockResult;
}): TaskFrameAside | null {
  const t = useExtracted();
  const title = useMockTitle();
  const { runner } = useMockScreen();
  const review = has.score && runner.view.review.length > 0;
  const after = getResultAsideParts(has).length > 0;

  if (!review && !after) {
    return null;
  }

  return {
    children: (
      <>
        {review && <ResultReview />}

        {preparation && (
          <TaskAsideSection title={t("Your preparation")}>
            <p className="w-full">
              <PreparationReadout change={preparation} className="text-4xl" />
            </p>
            <PreparationMeter change={preparation} />
          </TaskAsideSection>
        )}

        {(hasPlanChange(change) || result.movedTopics) && (
          <TaskAsideSection title={t("Your plan")}>
            {result.movedTopics && <MockMovedTopics topics={result.movedTopics} />}
            {hasPlanChange(change) && <MockPlanChange change={change} />}
          </TaskAsideSection>
        )}
      </>
    ),
    // Its blocks name themselves once the answers lead it, so the rail's own line would repeat them.
    label: review ? title(runner.view) : t("After this mock exam"),
    title: review ? undefined : t("After this mock exam"),
  };
}

/**
 * CSS picks between the phone's steps and the wide page, so the server already draws the one for
 * the screen's width.
 */
function useResultSteps(result: MockResult) {
  const { renderCeremony, runner } = useMockScreen();
  const essays = useEssayItems();
  const speaking = useSpeakingItems();
  const change = usePlanChange(runner.view.adapt);

  const preparation =
    result.preparation && hasShareMoved(result.preparation) ? result.preparation : null;

  const has: Record<MockResultPart, boolean> = {
    essays: essays.length > 0,
    plan: preparation !== null || hasPlanChange(change) || Boolean(result.movedTopics),
    score: result.total > 0 || (essays.length === 0 && speaking.length === 0),
    speaking: speaking.length > 0,
  };

  const aside = useResultAside({ change, has, preparation, result });

  const parts: Record<MockResultPart, StepsItem[]> = {
    essays,
    plan: [
      {
        content: (
          <MockPlanStep
            change={change}
            movedTopics={result.movedTopics}
            preparation={preparation}
          />
        ),
        finalAction: change.open && hasPlanChange(change) && <MockPlanAccept change={change} />,
        finalSecondAction: change.open && hasPlanChange(change) && (
          <MockPlanDecline change={change} />
        ),
        id: "plan",
      },
    ],
    score: [{ content: <ScoreStep result={result} />, id: "score" }],
    speaking,
  };

  const [first, ...rest] = getResultSteps(has).flatMap((step) =>
    parts[step.part].map((item) => ({ ...item, beside: step.beside })),
  );

  const opening = first && {
    ...first,
    content: has.score ? (
      first.content
    ) : (
      <>
        {first.content}
        <MockDayMoment />
      </>
    ),
    moment: getCeremonyMoment({ moments: runner.view, render: renderCeremony }),
  };

  return { aside, items: opening ? [opening, ...rest] : [] };
}

function MockResultSteps({ result }: { result: MockResult }) {
  const title = useMockTitle();
  const { ask, hrefs, runner } = useMockScreen();
  const { aside, items } = useResultSteps(result);

  return (
    <Steps
      aside={aside}
      exitHref={hrefs.exit}
      finalAction={<MockResultActions />}
      finalSecondAction={<MockResultContinue />}
      headerEnd={<MockResultDetails result={result} />}
      title={title(runner.view)}
      items={items.map((item) => ({
        ...item,
        action: (
          <>
            {item.action}
            {ask}
          </>
        ),
      }))}
    />
  );
}

export function MockResultView() {
  const { runner } = useMockScreen();
  const { result } = runner.view;

  return result ? <MockResultSteps result={result} /> : null;
}
