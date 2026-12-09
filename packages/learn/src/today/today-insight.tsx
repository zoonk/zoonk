"use client";

import { INSIGHT_EVENT_KINDS } from "@zoonk/core/analytics/events";
import { type MemoryInsightView } from "@zoonk/core/memory/memory-contract";
import { safeAsync } from "@zoonk/utils/error";
import { LightbulbIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import {
  Suggestion,
  SuggestionAction,
  SuggestionResult,
  SuggestionRow,
  SuggestionSaveError,
} from "../_components/suggestion";
import { useLearnAnalytics } from "../learn-context";
import { useTodayScreen } from "./today-context";
import { TodaySuggestionCard } from "./today-suggestion-card";

/** A tip from the learner's own answers, read in its row and answered there. */
function InsightNotice({ insight }: { insight: MemoryInsightView }) {
  const t = useExtracted();
  const { actions } = useTodayScreen();
  const [state, setState] = useState<"failed" | "noted" | null>(null);
  const [isPending, startTransition] = useTransition();

  const gotIt = () =>
    startTransition(async () => {
      const { data: saved } = await safeAsync(() =>
        actions.answerInsight({ insightId: insight.id, quote: null, status: "accepted" }),
      );

      setState(saved ? "noted" : "failed");
    });

  return (
    <Suggestion
      answered={state === "noted"}
      label={t("From your recent answers")}
      mark={<LightbulbIcon />}
    >
      {state === "noted" ? (
        <TodaySuggestionCard>
          <SuggestionResult>{t("Noted.")}</SuggestionResult>
        </TodaySuggestionCard>
      ) : (
        <SuggestionRow
          action={
            <SuggestionAction busy={isPending} onClick={gotIt} variant="outline">
              {t("Got it")}
            </SuggestionAction>
          }
        >
          {insight.message}
        </SuggestionRow>
      )}

      {state === "failed" && <SuggestionSaveError />}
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

/** A change to the plan is answered on the Plan, so only what Today can settle in a row shows here. */
export function TodayInsight() {
  const analytics = useLearnAnalytics();
  const { today } = useTodayScreen();
  const insight = useShownInsight(today.insight?.kind === "planChange" ? null : today.insight);

  useEffect(() => {
    if (insight) {
      analytics.track({
        name: "Insight Shown",
        properties: { insight: INSIGHT_EVENT_KINDS[insight.kind] },
      });
    }
  }, [analytics, insight]);

  return insight && <InsightNotice insight={insight} key={insight.id} />;
}
