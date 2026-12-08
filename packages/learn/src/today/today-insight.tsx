"use client";

import { INSIGHT_EVENT_KINDS } from "@zoonk/core/analytics/events";
import { type MemoryInsightView } from "@zoonk/core/memory/memory-contract";
import { safeAsync } from "@zoonk/utils/error";
import { LightbulbIcon, ListPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import {
  Suggestion,
  SuggestionAction,
  SuggestionActions,
  SuggestionDescription,
  SuggestionHeader,
  SuggestionResult,
  SuggestionRow,
  SuggestionSaveError,
  SuggestionSheet,
  useMainActionVariant,
} from "../_components/suggestion";
import { useLearnAnalytics } from "../learn-context";
import { PlanEffectDiff } from "../plan-diff/plan-effect-diff";
import { useAppliedLine } from "../plan/use-change-sentence";
import { useTodayDateKind } from "./today-change-sentence";
import { useTodayScreen } from "./today-context";
import { TodaySuggestionCard } from "./today-suggestion-card";

type InsightAnswer = "accepted" | "dismissed";

type InsightState =
  | { answer: InsightAnswer }
  | { failed: true }
  | { repriced: MemoryInsightView }
  | null;

function insightMark(insight: MemoryInsightView): React.ReactNode {
  if (insight.kind === "tip") {
    return <LightbulbIcon />;
  }

  return insight.planChange?.status === "applied" ? <ListPlusIcon /> : undefined;
}

/** Only a proposed plan change opens a sheet, to show what changes; the card's line says the rest. */
function useInsightChoices(insight: MemoryInsightView) {
  const t = useExtracted();

  if (insight.kind === "planChange") {
    return insight.planChange?.status === "proposed"
      ? { accept: t("Add it"), dismiss: t("No thanks"), open: t("See what changes") }
      : { accept: t("Keep it"), dismiss: t("Undo"), open: null };
  }

  return { accept: t("Got it"), dismiss: null, open: null };
}

function useAnsweredText(insight: MemoryInsightView) {
  const t = useExtracted();
  const appliedLine = useAppliedLine();

  return (answer: InsightAnswer): string => {
    if (insight.kind === "planChange") {
      return answer === "accepted"
        ? (appliedLine(null) ?? t("Done."))
        : t("Your plan stays as it was.");
    }

    return t("Noted.");
  };
}

function useInsightAnswer(insight: MemoryInsightView) {
  const { actions } = useTodayScreen();
  const [state, setState] = useState<InsightState>(null);
  const [isPending, startTransition] = useTransition();

  const shown = state !== null && "repriced" in state ? state.repriced : insight;

  const answer = (status: InsightAnswer) => {
    startTransition(async () => {
      const { data: saved } = await safeAsync(() =>
        actions.answerInsight({
          insightId: shown.id,
          quote: shown.planChange?.quote ?? null,
          status,
        }),
      );

      if (!saved) {
        setState({ failed: true });
        return;
      }

      // Accepted, and still waiting: its plan change's numbers moved, so it asks again.
      setState(
        status === "accepted" && saved.status === "pending"
          ? { repriced: saved }
          : { answer: status },
      );
    });
  };

  return { answer, isPending, state };
}

function InsightActions({
  choices,
  insight,
  isPending,
  onAnswer,
}: {
  choices: ReturnType<typeof useInsightChoices>;
  insight: MemoryInsightView;
  isPending: boolean;
  onAnswer: (status: InsightAnswer) => void;
}) {
  const mainVariant = useMainActionVariant();

  return (
    <SuggestionActions
      main={
        (insight.planChange?.status === "applied" || insight.planChange?.canApply) && (
          <SuggestionAction
            onClick={() => onAnswer("accepted")}
            busy={isPending}
            variant={mainVariant}
          >
            {choices.accept}
          </SuggestionAction>
        )
      }
    >
      {choices.dismiss && (
        <SuggestionAction
          onClick={() => onAnswer("dismissed")}
          disabled={isPending}
          variant="outline"
        >
          {choices.dismiss}
        </SuggestionAction>
      )}
    </SuggestionActions>
  );
}

function InsightNotice({ insight: opened }: { insight: MemoryInsightView }) {
  const t = useExtracted();
  const dateKind = useTodayDateKind();
  const { answer, isPending, state } = useInsightAnswer(opened);
  const repriced = state !== null && "repriced" in state;
  const insight = repriced ? state.repriced : opened;
  const answeredText = useAnsweredText(insight);
  const choices = useInsightChoices(insight);
  const failed = state !== null && "failed" in state;
  const result = state && "answer" in state ? answeredText(state.answer) : null;
  // A tip is read in its row and answered there; only a plan change opens a sheet to show what changes.
  const answersInRow = insight.kind !== "planChange";

  const gotIt = (
    <SuggestionAction busy={isPending} onClick={() => answer("accepted")} variant="outline">
      {choices.accept}
    </SuggestionAction>
  );

  return (
    <Suggestion
      answered={result !== null}
      label={t("From your recent answers")}
      mark={insightMark(insight)}
    >
      {result ? (
        <TodaySuggestionCard>
          <SuggestionResult>{result}</SuggestionResult>
          {failed && <SuggestionSaveError />}
        </TodaySuggestionCard>
      ) : (
        <SuggestionRow action={answersInRow ? gotIt : undefined}>{insight.message}</SuggestionRow>
      )}

      {answersInRow && failed && <SuggestionSaveError />}

      {!answersInRow && (
        <SuggestionSheet>
          <SuggestionHeader>{t("From your recent answers")}</SuggestionHeader>
          <SuggestionDescription>{insight.message}</SuggestionDescription>
          {insight.planChange?.status === "proposed" && (
            <PlanEffectDiff
              dateKind={dateKind}
              effect={insight.planChange.effect}
              repriced={repriced}
            />
          )}

          {result ? (
            <SuggestionResult>{result}</SuggestionResult>
          ) : (
            <InsightActions
              choices={choices}
              insight={insight}
              isPending={isPending}
              onAnswer={answer}
            />
          )}

          {failed && <SuggestionSaveError />}
        </SuggestionSheet>
      )}
    </Suggestion>
  );
}

/**
 * Answering refreshes Today, which no longer carries the insight; the card stays until the learner
 * leaves, to show what the answer did.
 */
function useShownInsight(insight: MemoryInsightView | null): MemoryInsightView | null {
  const [shown, setShown] = useState(insight);

  if (insight && insight.id !== shown?.id) {
    setShown(insight);
  }

  return insight ?? shown;
}

export function TodayInsight() {
  const analytics = useLearnAnalytics();
  const { today } = useTodayScreen();
  const insight = useShownInsight(today.insight);

  useEffect(() => {
    if (insight) {
      analytics.track({
        name: "Insight Shown",
        properties: { insight: INSIGHT_EVENT_KINDS[insight.kind] },
      });
    }
  }, [analytics, insight]);

  if (!insight) {
    return null;
  }

  return <InsightNotice insight={insight} key={insight.id} />;
}
