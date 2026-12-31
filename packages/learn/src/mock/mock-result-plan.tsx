"use client";

import { type MockResult } from "@zoonk/core/exams/mocks/mock-contract";
import { type MockAdaptView } from "@zoonk/core/exams/mocks/mock-view-contract";
import { Button } from "@zoonk/ui/components/button";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { ArrowUpIcon, CircleCheckIcon, MinusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
} from "../_components/list-group";
import { PageSection, PageSectionTitle } from "../_components/page";
import { PendingMeter, PendingReadout } from "../_components/pending-readout";
import { useChangeSaveErrorMessage } from "../_components/save-error";
import { StepCard, StepHeader, StepTitle } from "../_components/step-card";
import { TaskMainButton } from "../shell/task-frame";
import { type MockPlanOfferOutcome, useMockScreen } from "./mock-context";
import { PreparationMeter, PreparationReadout } from "./mock-result-preparation";

type Answer = { outcome: MockPlanOfferOutcome } | { declined: true } | { failed: true };

const TOPICS_NAMED = 3;

/** The one offer a result can make: skipping lessons the mock showed the learner already knows. */
export function usePlanChange(adapt: MockAdaptView | null) {
  const { actions } = useMockScreen();
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [isPending, startTransition] = useTransition();
  const open = adapt !== null && (answer === null || "failed" in answer);

  return {
    accept: () =>
      startTransition(async () => {
        const outcome = await untilNavigation(actions.adapt()).catch(() => null);

        if (outcome === LEFT) {
          return;
        }

        setAnswer(outcome ? { outcome } : { failed: true });
      }),
    adapt,
    answer,
    decline: () => setAnswer({ declined: true }),
    isPending,
    open,
  };
}

export type PlanChange = ReturnType<typeof usePlanChange>;

/** The plan can't change until the mock settled, so its offer shows but can't be answered yet. */
function useOfferWaits(): boolean {
  return useMockScreen().runner.view.settling;
}

/** Declining writes nothing, so the step says the plan stays rather than reading as still open. */
function useAnswerLine() {
  const t = useExtracted();
  const saveError = useChangeSaveErrorMessage();

  return (answer: Answer): string => {
    if ("declined" in answer) {
      return t("Your plan stays as it is.");
    }

    if ("failed" in answer) {
      return saveError;
    }

    if (answer.outcome.status !== "applied") {
      return t("Your plan didn’t need to change.");
    }

    return t("{count, plural, one {# lesson} other {# lessons}} skipped.", {
      count: answer.outcome.lessonsSkipped,
    });
  };
}

function PlanChangeStatus({ answer }: { answer: Answer | null }) {
  const answerLine = useAnswerLine();

  if (!answer) {
    return null;
  }

  const applied = "outcome" in answer && answer.outcome.status === "applied";

  return (
    <div className="text-muted-foreground flex flex-col gap-1 text-sm" role="status">
      <p className="flex items-start gap-2">
        {applied && (
          <CircleCheckIcon
            aria-hidden="true"
            className="text-success-text mt-0.5 size-4 shrink-0"
          />
        )}
        {answerLine(answer)}
      </p>
    </div>
  );
}

function useOfferCopy(adapt: MockAdaptView) {
  const t = useExtracted();

  return {
    accept: t("Skip them"),
    decline: t("Keep them"),
    title: t("Skip {count, plural, one {# lesson} other {# lessons}} you already know?", {
      count: adapt.skip.lessons,
    }),
  };
}

type OpenPlanChange = PlanChange & { adapt: MockAdaptView };

/** What the mock does to each topic's lessons: they leave the plan, or already come sooner. */
const TOPIC_MARKS = {
  skip: { className: "text-warning", icon: <MinusIcon /> },
  sooner: { className: "text-success-text", icon: <ArrowUpIcon /> },
} as const;

function TopicRows({
  mark,
  topics,
}: {
  mark: keyof typeof TOPIC_MARKS;
  topics: readonly string[];
}) {
  const { className, icon } = TOPIC_MARKS[mark];

  return (
    <ListGroup className="w-full" role="list">
      {topics.map((topic) => (
        <ListRow key={topic} role="listitem">
          <ListRowLeading>
            <ListRowIcon className={className}>{icon}</ListRowIcon>
          </ListRowLeading>
          <ListRowBody>
            <ListRowContent>
              <ListRowTitle className="font-normal">{topic}</ListRowTitle>
            </ListRowContent>
          </ListRowBody>
        </ListRow>
      ))}
    </ListGroup>
  );
}

/**
 * `answers={false}` leaves the open question's answers to the result's bar (`MockPlanDecline`,
 * `MockPlanAccept`), where the step that asks it is the last one.
 */
export function MockPlanChange({
  answers = true,
  change,
  showTitle = true,
}: {
  answers?: boolean;
  change: OpenPlanChange;
  showTitle?: boolean;
}) {
  const titleId = useId();
  const copy = useOfferCopy(change.adapt);
  const waits = useOfferWaits();

  return (
    <div className="flex w-full flex-col items-start gap-4">
      <PlanChangeStatus answer={change.answer} />

      {change.open && (
        <div
          aria-labelledby={showTitle ? titleId : undefined}
          className="flex w-full flex-col items-start gap-3"
          role="group"
        >
          {showTitle && (
            <p className="text-lg font-semibold text-balance" id={titleId}>
              {copy.title}
            </p>
          )}
          <TopicRows mark="skip" topics={change.adapt.skip.topics} />

          {answers && (
            <div className="flex flex-wrap gap-2">
              <Button
                busy={change.isPending}
                disabled={waits}
                focusableWhenDisabled
                onClick={change.accept}
                size="sm"
                variant="outline"
              >
                {copy.accept}
              </Button>
              <Button
                disabled={change.isPending || waits}
                focusableWhenDisabled
                onClick={change.decline}
                size="sm"
                variant="ghost"
              >
                {copy.decline}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * The open question's answers in the result's bar, in place of its way on: "Continue" there would
 * leave the question unanswered as if it were an answer. The way on comes back once it's answered.
 * Declining is the bar's second action and accepting its main one.
 */
export function MockPlanDecline({ change }: { change: OpenPlanChange }) {
  const copy = useOfferCopy(change.adapt);
  const waits = useOfferWaits();

  return (
    <Button
      disabled={change.isPending || waits}
      focusableWhenDisabled
      onClick={change.decline}
      size="xl"
      variant="outline"
    >
      {copy.decline}
    </Button>
  );
}

export function MockPlanAccept({ change }: { change: OpenPlanChange }) {
  const copy = useOfferCopy(change.adapt);
  const waits = useOfferWaits();

  return (
    <TaskMainButton busy={change.isPending} disabled={waits} onClick={change.accept}>
      {copy.accept}
    </TaskMainButton>
  );
}

export function hasPlanChange(change: PlanChange): change is OpenPlanChange {
  return change.adapt !== null;
}

function OfferTitle({ adapt }: { adapt: MockAdaptView }) {
  return useOfferCopy(adapt).title;
}

type MovedTopics = MockResult["movedTopics"];

export function useMovedTopicsTitle() {
  const t = useExtracted();

  return () =>
    t({
      description:
        "On a mock exam's result: the plan now studies these topics sooner, since the learner got questions on them wrong. The topics follow, one per line.",
      message: "These topics now come sooner",
    });
}

/** The plan already moved these earlier when the mock finished: there's nothing to answer. */
export function MockMovedTopics({ topics }: { topics: NonNullable<MovedTopics> }) {
  return <TopicRows mark="sooner" topics={topics.slice(0, TOPICS_NAMED)} />;
}

/** `pending` keeps the preparation's place while the settlement measures it, so nothing moves. */
export function MockPlanStep({
  change,
  movedTopics,
  pending,
  preparation,
}: {
  change: PlanChange;
  movedTopics: MovedTopics;
  pending: boolean;
  preparation: MockResult["preparation"];
}) {
  const t = useExtracted();
  const movedTitle = useMovedTopicsTitle();
  const measured = pending || preparation !== null;
  const movedIsTitle = !measured && Boolean(movedTopics);

  return (
    <StepCard className="gap-8">
      <StepHeader aria-busy={pending} className="w-full gap-3">
        {!movedIsTitle && !measured && (
          <p className="text-muted-foreground text-sm">{t("Your plan")}</p>
        )}
        <StepTitle className="w-full">
          {pending && <PendingReadout>{t("Your preparation")}</PendingReadout>}
          {preparation && !pending && <PreparationReadout change={preparation} />}
          {movedIsTitle && movedTitle()}
          {!measured && !movedTopics && change.adapt && <OfferTitle adapt={change.adapt} />}
        </StepTitle>
        {pending && <PendingMeter />}
        {preparation && !pending && <PreparationMeter change={preparation} />}
      </StepHeader>

      {movedTopics && (
        <PageSection className="w-full items-start">
          {!movedIsTitle && <PageSectionTitle>{movedTitle()}</PageSectionTitle>}
          <MockMovedTopics topics={movedTopics} />
        </PageSection>
      )}
      {hasPlanChange(change) && (
        <MockPlanChange
          answers={false}
          change={change}
          showTitle={measured || Boolean(movedTopics)}
        />
      )}
    </StepCard>
  );
}
