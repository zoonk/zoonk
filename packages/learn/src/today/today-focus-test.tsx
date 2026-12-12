"use client";

import { type TodayFocusTest as FocusTestOffer } from "@zoonk/core/learner/placement/focus-test-contract";
import { LEFT, untilNavigation } from "@zoonk/ui/lib/page-visit";
import { safeAsync } from "@zoonk/utils/error";
import { CrosshairIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import {
  Suggestion,
  SuggestionAction,
  SuggestionActions,
  SuggestionContent,
  SuggestionDescription,
  SuggestionHeader,
  SuggestionLine,
  SuggestionOpen,
  SuggestionResult,
  SuggestionSaveError,
  SuggestionSummary,
  useMainActionVariant,
} from "../_components/suggestion";
import { useFocusTestLine, useFocusTestTitle } from "../focus-test/use-focus-test-texts";
import { useTodayScreen } from "./today-context";

function FocusTestNotice({
  offer,
  onDismiss,
}: {
  offer: FocusTestOffer;
  onDismiss: (kept: FocusTestOffer | null) => void;
}) {
  const t = useExtracted();
  const mainVariant = useMainActionVariant();
  const { actions } = useTodayScreen();
  const title = useFocusTestTitle();
  const line = useFocusTestLine();
  const [state, setState] = useState<"dismissed" | "failed" | null>(null);
  // Stays busy after the start is saved, until the test's page replaces this one.
  const [starting, setStarting] = useState(false);
  const [isPending, startTransition] = useTransition();
  const busy = isPending || starting;
  const result = state === "dismissed" ? t("Noted. You can take the test from your plan.") : null;

  useEffect(() => () => setStarting(false), []);

  const start = () => {
    setStarting(true);

    startTransition(async () => {
      const { data: started } = await safeAsync(() => actions.startFocusTest());
      setStarting(Boolean(started));
      setState(started ? null : "failed");
    });
  };

  const dismiss = () => {
    onDismiss(offer);

    startTransition(async () => {
      const { data: saved } = await safeAsync(() => untilNavigation(actions.dismissFocusTest()));

      if (saved === LEFT) {
        return;
      }

      setState(saved ? "dismissed" : "failed");

      if (!saved) {
        onDismiss(null);
      }
    });
  };

  return (
    <Suggestion answered={result !== null} label={t("Focus test")} mark={<CrosshairIcon />}>
      <SuggestionLine>
        {result ? (
          <SuggestionResult>{result}</SuggestionResult>
        ) : (
          <>
            <SuggestionSummary>{t("The Focus test shows what to study most.")}</SuggestionSummary>
            <SuggestionOpen />
          </>
        )}
      </SuggestionLine>

      <SuggestionContent>
        <SuggestionHeader>{title(true)}</SuggestionHeader>

        {result ? (
          <SuggestionResult>{result}</SuggestionResult>
        ) : (
          <>
            <SuggestionDescription>{line.timed(offer.minutes)}</SuggestionDescription>

            <SuggestionActions
              main={
                <SuggestionAction
                  onClick={start}
                  busy={starting}
                  disabled={busy}
                  variant={mainVariant}
                >
                  {t("Start the test")}
                </SuggestionAction>
              }
            >
              <SuggestionAction onClick={dismiss} disabled={busy} variant="outline">
                {t("Not now")}
              </SuggestionAction>
            </SuggestionActions>
          </>
        )}

        {state === "failed" && <SuggestionSaveError />}
      </SuggestionContent>
    </Suggestion>
  );
}

/**
 * "Not now" refreshes Today, which then no longer carries the offer; the card stays to show what
 * the answer did. An offer gone for any other reason, such as a test taken since, is gone here too.
 */
export function TodayFocusTest() {
  const { today } = useTodayScreen();
  const [dismissed, setDismissed] = useState<FocusTestOffer | null>(null);
  const offer = today.focusTest ?? dismissed;

  return offer && <FocusTestNotice offer={offer} onDismiss={setDismissed} />;
}
