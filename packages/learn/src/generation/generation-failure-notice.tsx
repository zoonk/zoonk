"use client";

import { reportShownFailure } from "@zoonk/core/analytics/sentry-browser";
import { Button } from "@zoonk/ui/components/button";
import { CircleAlertIcon, WifiOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect } from "react";
import {
  NoticeCard,
  NoticeCardActions,
  NoticeCardContent,
  NoticeCardDescription,
  NoticeCardLeading,
  NoticeCardTitle,
} from "../_components/notice-card";
import { type GenerationFailure } from "./generation-run";

/** A lost connection says nothing about the work, which may still be running, so it isn't reported. */
const SHOWN_FAILURE = {
  connection: null,
  generation: "something being prepared that failed",
  notStarted: "something being prepared that never started",
} satisfies Record<GenerationFailure, string | null>;

export function GenerationFailureNotice({
  barHasMainAction = false,
  children,
  failure,
  retry,
  standalone = false,
}: {
  /** The screen's bar holds its one main action, so retrying is a secondary button here. */
  barHasMainAction?: boolean;
  children?: React.ReactNode;
  failure: GenerationFailure;
  retry?: () => void;
  standalone?: boolean;
}) {
  const t = useExtracted();

  useEffect(() => {
    const shown = SHOWN_FAILURE[failure];

    if (shown) {
      reportShownFailure(shown);
    }
  }, [failure]);

  const failed = {
    action: t("Try again"),
    description: null,
    title: t({
      description:
        "The title of a notice over something being prepared for the learner (a lesson, a list, a map) that failed or never started. A Try again button follows.",
      message: "Something went wrong on our side",
    }),
  };

  const copy = {
    connection: {
      action: t("Reconnect"),
      description: t("We stopped getting updates. It may still be working."),
      title: t("Connection lost"),
    },
    generation: failed,
    notStarted: failed,
  }[failure];

  const Icon = failure === "connection" ? WifiOffIcon : CircleAlertIcon;

  if (!standalone) {
    return (
      <NoticeCard className="max-w-column" role="alert">
        <NoticeCardLeading className="text-muted-foreground">
          <Icon aria-hidden="true" />
        </NoticeCardLeading>
        <NoticeCardContent>
          <NoticeCardTitle>{copy.title}</NoticeCardTitle>
          {copy.description && <NoticeCardDescription>{copy.description}</NoticeCardDescription>}
          {retry && (
            <NoticeCardActions>
              <Button size="lg" onClick={retry} variant={barHasMainAction ? "outline" : "default"}>
                {copy.action}
              </Button>
            </NoticeCardActions>
          )}
        </NoticeCardContent>
      </NoticeCard>
    );
  }

  return (
    <div className="max-w-column flex flex-col gap-3" role="alert">
      {children ?? (
        <>
          <Icon aria-hidden="true" className="text-warning-text size-10" />
          <h2 className="text-title wrap-break-word">{copy.title}</h2>
          {copy.description && <p className="text-muted-foreground">{copy.description}</p>}
        </>
      )}
      {retry && (
        <Button
          className="mt-2 w-full sm:w-fit"
          size="xl"
          onClick={retry}
          variant={barHasMainAction ? "outline" : "default"}
        >
          {copy.action}
        </Button>
      )}
    </div>
  );
}
