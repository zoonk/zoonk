"use client";

import { type MockView } from "@zoonk/core/exams/mocks/mock-contract";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { PendingMeter } from "../_components/pending-readout";
import { StepCard } from "../_components/step-card";
import { Steps, type StepsItem } from "../_components/steps";
import { TaskAsideSection } from "../_components/task-layout";
import { ResultStory } from "../session/story/result-story";
import { getEarnedBeats } from "../session/story/story-beats";
import { type TaskFrameAside } from "../shell/task-frame";
import { useMockScreen } from "./mock-context";
import { useMockTitle } from "./mock-labels";
import {
  MockFinalAction,
  MockResultActions,
  MockResultContinue,
  QueuedWayOn,
} from "./mock-result-actions";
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
import { PreparationMeter, PreparationReadout } from "./mock-result-preparation";
import { ScoreHeading, ScoreTests } from "./mock-result-score";
import { ResultSection } from "./mock-result-section";
import { useSpeakingItems } from "./mock-result-speaking";
import { type MockResultPart, getResultAsideParts, getResultSteps } from "./mock-result-steps";
import { MockReview } from "./mock-review";
import { useMockVerdict } from "./use-mock-verdict";

type MockResult = NonNullable<MockView["result"]>;

function hasSummary(result: MockResult): boolean {
  return hasAnswerCounts(result) || hasBreakdown(result);
}

function MockResultSummary({
  counts,
  result,
}: {
  counts: MockView["scoreNotes"]["counts"];
  result: MockResult;
}) {
  const t = useExtracted();

  return (
    <>
      {hasAnswerCounts(result) && (
        <ResultSection title={t("Answers")}>
          <MockResultAnswers result={result} />
        </ResultSection>
      )}
      {hasBreakdown(result) && <MockResultBreakdown counts={counts} result={result} />}
    </>
  );
}

/**
 * A mock's score, its verdict, its answers and each subject's or topic's rows: the result's first
 * card. `counts` is the unit the score is in, so the rows under it add up to it.
 */
export function MockScoreCard({
  children,
  examName,
  counts,
  result,
  scale,
  title,
  total,
  verdict,
}: {
  children?: React.ReactNode;
  examName?: string | null;
  counts: MockView["scoreNotes"]["counts"];
  result: MockResult;
  scale?: MockView["scoreNotes"]["scale"];
  title: string;
  total?: MockView["scoreNotes"]["total"];
  verdict: string | null;
}) {
  return (
    <StepCard className="gap-8">
      <div className="flex w-full flex-col items-start gap-6">
        <ScoreHeading
          examName={examName}
          counts={counts}
          result={result}
          scale={scale}
          title={title}
          total={total}
        />

        {verdict && (
          <p className="text-reading font-medium" data-slot="mock-verdict">
            {verdict}
          </p>
        )}
        <ScoreTests counts={counts} result={result} total={total} />
      </div>

      {hasSummary(result) && (
        <div className="flex w-full flex-col gap-8" data-slot="mock-summary">
          <MockResultSummary counts={counts} result={result} />
        </div>
      )}

      {children}
    </StepCard>
  );
}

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
  const title = useMockTitle();
  const { runner } = useMockScreen();
  const verdict = useMockVerdict({ result, verdict: runner.view.verdict });

  return (
    <MockScoreCard
      examName={runner.view.examName}
      counts={runner.view.scoreNotes.counts}
      result={result}
      scale={runner.view.scoreNotes.scale}
      title={title(runner.view)}
      total={runner.view.scoreNotes.total}
      verdict={verdict}
    >
      <div className="with-aside:hidden w-full">
        <ResultReview />
      </div>
    </MockScoreCard>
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

        {runner.view.settling && runner.view.goalId && (
          <TaskAsideSection title={t("Your preparation")}>
            <Skeleton className="h-10 w-1/2" />
            <PendingMeter />
          </TaskAsideSection>
        )}

        {preparation && (
          <TaskAsideSection title={t("Your preparation")}>
            <p className="w-full">
              <PreparationReadout change={preparation} />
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
 * the screen's width. A mock with a goal always ends its phone steps on the plan step, so the
 * steps it shows first never change once its settlement measures the preparation.
 */
function useResultSteps(result: MockResult) {
  const { runner } = useMockScreen();
  const { view } = runner;
  const essays = useEssayItems();
  const speaking = useSpeakingItems();
  const change = usePlanChange(view.adapt);

  const planChanged = hasPlanChange(change) || Boolean(result.movedTopics);

  const has: Record<MockResultPart, boolean> = {
    essays: essays.length > 0,
    plan: view.goalId !== null || planChanged,
    score: result.total > 0 || (essays.length === 0 && speaking.length === 0),
    speaking: speaking.length > 0,
  };

  // A goal's preparation shows beside the report from the first render, so nothing moves when
  // the settlement measures it, even when it didn't change.
  const aside = useResultAside({ change, has, preparation: result.preparation, result });

  const parts: Record<MockResultPart, StepsItem[]> = {
    essays,
    plan: [
      {
        content: (
          <MockPlanStep
            change={change}
            movedTopics={result.movedTopics}
            pending={view.settling && view.goalId !== null}
            preparation={result.preparation}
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

  const items = getResultSteps(has).flatMap((step) =>
    parts[step.part].map((item) => ({ ...item, beside: step.beside })),
  );

  return { aside, items };
}

function MockResultSteps({ result }: { result: MockResult }) {
  const title = useMockTitle();
  const { ask, buddy, hrefs, runner } = useMockScreen();
  const { aside, items } = useResultSteps(result);
  const { view } = runner;
  const [queued, setQueued] = useState<number | null>(null);
  const exit = useRef<HTMLAnchorElement>(null);

  // What it earned is known once it settles; until then the report has nothing after it.
  const earned = view.settling
    ? []
    : getEarnedBeats({
        ceremony: view.ceremony,
        certificates: view.certificates,
        id: view.blockId,
        missions: view.missionMoment,
        reached: view.reached,
        week: view.week,
      });

  return (
    <ResultStory
      buddy={buddy}
      earned={earned}
      exitHref={hrefs.exit}
      goalId={view.goalId}
      wayOn={<MockResultActions />}
      wayOnSecondary={<MockResultContinue />}
    >
      {(page) => (
        <>
          <QueuedWayOn exit={exit} page={page} queued={queued} />
          <Steps
            // The report counts its own steps; what it earned counts itself after Continue.
            after={0}
            aside={aside}
            ask={ask}
            exitHref={hrefs.exit}
            finalAction={
              <MockFinalAction
                exit={exit}
                onQueue={setQueued}
                page={page}
                queued={queued !== null}
              />
            }
            finalSecondAction={
              page.next || view.settling || queued !== null ? null : <MockResultContinue />
            }
            headerEnd={<MockResultDetails result={result} />}
            items={items}
            kept={page.kept}
            renderQuietFinal={(label) => (
              <MockFinalAction
                exit={exit}
                onQueue={setQueued}
                page={page}
                queued={queued !== null}
                quiet={label}
              />
            )}
            startAtEnd={page.startAtEnd}
            title={title(runner.view)}
          />
        </>
      )}
    </ResultStory>
  );
}

export function MockResultView() {
  const { runner } = useMockScreen();
  const { result } = runner.view;

  return result ? <MockResultSteps result={result} /> : null;
}
