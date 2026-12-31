"use client";

import { reportShownFailure } from "@zoonk/core/analytics/sentry-browser";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { cn } from "@zoonk/ui/lib/utils";
import { FlagIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef } from "react";
import { focusWhenLost, isFocusLost } from "../_utils/is-focus-lost";
import { useSentenceSpace } from "../_utils/locale";
import { SENTENCE_WITH_ACTION_CLASS } from "../_utils/sentence-action";
import { useOffline } from "../_utils/use-connection";
import { useReportShownFailure } from "../_utils/use-report-shown-failure";
import { useContentFeedback } from "../feedback/feedback-context";

function ReportSaveProblem() {
  const t = useExtracted("feedback");
  const feedback = useContentFeedback();

  if (!feedback) {
    return null;
  }

  return (
    <Button
      aria-haspopup="dialog"
      className="inline-flex"
      icon={<FlagIcon aria-hidden="true" />}
      onClick={(event) =>
        feedback.openFeedbackForm({
          context: { reportType: "saveFailure", screen: "answers-save-error" },
          isReport: true,
          opener: event.currentTarget,
        })
      }
      type="button"
      variant="link"
    >
      {t("Report a problem")}
    </Button>
  );
}

/** `failures` counts the saves that failed in a row, so a retry that fails again reads differently. */
/** `message` replaces the first failure's line; null when the title over it already says so. */
export function AnswersSaveError({
  failures,
  message,
  onRetry,
  onReconnect = onRetry,
}: {
  failures: number;
  message?: string | null;
  onRetry?: () => void;
  onReconnect?: () => void;
}) {
  const t = useExtracted();
  const space = useSentenceSpace();
  const retry = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const button = retry.current;
    const bar = button?.closest("[data-slot=bottom-bar]");

    if (!button || !bar) {
      return;
    }

    const active = document.activeElement;

    if (
      isFocusLost(active) ||
      bar.contains(active) ||
      active?.matches("[data-slot=question-title]")
    ) {
      button.focus();
    }

    return () => {
      focusWhenLost(bar.querySelector<HTMLElement>("button[aria-busy=true]"));
    };
  }, []);

  const offline = useOffline(onReconnect);

  useReportShownFailure("answers that didn't go through");

  const repeats = !offline && failures > 1;

  if (message === null && !offline && !repeats) {
    return null;
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <p className={cn("text-destructive-text text-sm", SENTENCE_WITH_ACTION_CLASS)} role="alert">
        {offline && t("Connection lost")}
        {repeats && t("Still not going through. You can come back later.")}
        {!offline && !repeats && (message ?? t("Not saved yet"))}
        {onRetry && (
          <>
            {space}
            <Button className="-mx-1 px-1" onClick={onRetry} ref={retry} variant="link">
              {t("Try again")}
            </Button>
          </>
        )}
      </p>
      {repeats && <ReportSaveProblem />}
    </div>
  );
}

export function useChangeSaveErrorMessage(): string {
  const t = useExtracted();
  return t("That didn’t save. Try again.");
}

/** A change that didn't save says so in the shared toast, so nothing under its control moves. */
export function useChangeSaveFailed(detail?: string): () => void {
  const message = useChangeSaveErrorMessage();

  return () => {
    reportShownFailure("a change that didn't save");
    showErrorToast(detail ?? message);
  };
}

export function ChangeSaveError({
  children,
  className,
  expected = false,
}: {
  children?: React.ReactNode;
  className?: string;
  /** A notice about what the learner gave, such as a photo too blurry to read: nothing failed. */
  expected?: boolean;
}) {
  const message = useChangeSaveErrorMessage();

  useReportShownFailure(expected ? null : "a failure line");

  return (
    <p className={cn("text-destructive-text text-sm", className)} role="alert">
      {children ?? message}
    </p>
  );
}
