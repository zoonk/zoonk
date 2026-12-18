"use client";

import { type MockView } from "@zoonk/core/exams/mocks/mock-contract";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { PendingMeter } from "../_components/pending-readout";
import { StepCard, StepHeader, StepTitle } from "../_components/step-card";
import { Steps, type StepsItem } from "../_components/steps";
import { TaskAsideSection } from "../_components/task-layout";
import { type ResultPage, ResultStory } from "../session/story/result-story";
import { getEarnedBeats } from "../session/story/story-beats";
import { type TaskFrameAside } from "../shell/task-frame";
import { useMockScreen } from "./mock-context";
import { useMockTitle } from "./mock-labels";
import {
  MockFinalAction,
  MockResultActions,
  MockResultContinue,
  QueuedWayOn,
  cancelOnMove,
} from "./mock-result-actions";
import { MockResultBreakdown, hasBreakdown } from "./mock-result-breakdown";
import { MockResultDetails } from "./mock-result-details";
import { useEssayItems } from "./mock-result-essays";
import { MockResultExport } from "./mock-result-export";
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

/**
 * A mock's score, its verdict and each subject's or topic's rows: the result's first card. `counts`
 * is the unit the score is in, so the rows under it add up to it. On a wide screen the subjects sit
 * beside it and the answers under it.
 */
export function MockScoreCard({
  children,
  counts,
  result,
  scale,
  title,
  total,
  verdict,
}: {
  children?: React.ReactNode;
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
        <ScoreHeading counts={counts} result={result} scale={scale} title={title} total={total} />

        {verdict && (
          <p className="text-reading font-medium" data-slot="mock-verdict">
            {verdict}
          </p>
        )}
        <ScoreTests counts={counts} result={result} total={total} />
      </div>

      {hasBreakdown(result) && (
        <div className="with-aside:hidden flex w-full flex-col gap-8" data-slot="mock-summary">
          <MockResultBreakdown counts={counts} result={result} />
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

/** On a phone the answers are a step of their own, after the score. */
function AnswersStep() {
  const t = useExtracted();

  return (
    <StepCard className="gap-6">
      <StepHeader>
        <StepTitle>{t("Answers")}</StepTitle>
      </StepHeader>
      <ResultReview />
    </StepCard>
  );
}

function ScoreStep({ result }: { result: MockResult }) {
  const t = useExtracted();
  const title = useMockTitle();
  const { runner } = useMockScreen();
  const verdict = useMockVerdict({ result, verdict: runner.view.verdict });

  return (
    <MockScoreCard
      counts={runner.view.scoreNotes.counts}
      result={result}
      scale={runner.view.scoreNotes.scale}
      title={title(runner.view)}
      total={runner.view.scoreNotes.total}
      verdict={verdict}
    >
      {runner.view.review.length > 0 && (
        <div className="without-aside:hidden w-full">
          <ResultSection title={t("Answers")}>
            <ResultReview />
          </ResultSection>
        </div>
      )}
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
  const subjects = has.score && hasBreakdown(result);
  const after = getResultAsideParts(has).length > 0;

  if (!subjects && !after) {
    return null;
  }

  return {
    children: (
      <>
        {subjects && <MockResultBreakdown counts={runner.view.scoreNotes.counts} result={result} />}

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
    // Its blocks name themselves once the subjects lead it, so the rail's own line would repeat them.
    label: subjects ? title(runner.view) : t("After this mock exam"),
    title: subjects ? undefined : t("After this mock exam"),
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
    answers: view.review.length > 0,
    essays: essays.length > 0,
    plan: view.goalId !== null || planChanged,
    score: result.total > 0 || (essays.length === 0 && speaking.length === 0),
    speaking: speaking.length > 0,
  };

  // A goal's preparation shows beside the report from the first render, so nothing moves when
  // the settlement measures it, even when it didn't change.
  const aside = useResultAside({ change, has, preparation: result.preparation, result });

  const parts: Record<MockResultPart, StepsItem[]> = {
    answers: [{ content: <AnswersStep />, id: "answers" }],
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

  const wayOn = (page: ResultPage, quiet?: string) => (
    <MockFinalAction
      exit={exit}
      onQueue={setQueued}
      page={page}
      queued={queued !== null}
      quiet={quiet}
    />
  );

  return (
    <ResultStory
      buddy={buddy}
      earned={earned}
      exitHref={hrefs.exit}
      wayOn={<MockResultActions />}
      wayOnSecondary={<MockResultContinue />}
    >
      {(page) => (
        <>
          <QueuedWayOn exit={exit} onDone={() => setQueued(null)} page={page} queued={queued} />
          <Steps
            // The report counts its own steps; what it earned counts itself after Continue.
            after={0}
            aside={aside}
            ask={ask}
            exitHref={hrefs.exit}
            finalAction={wayOn(page)}
            finalSecondAction={
              page.next || view.settling || queued !== null ? null : <MockResultContinue />
            }
            headerEnd={
              <div className="flex items-center gap-2">
                <MockResultExport />
                <MockResultDetails result={result} />
              </div>
            }
            items={items}
            kept={cancelOnMove(page.kept, () => setQueued(null))}
            renderQuietFinal={(label) => wayOn(page, label)}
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
