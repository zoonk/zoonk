"use client";

import { Button } from "@zoonk/ui/components/button";
import { CircleAlertIcon, WifiOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import {
  NoticeCard,
  NoticeCardActions,
  NoticeCardContent,
  NoticeCardDescription,
  NoticeCardLeading,
  NoticeCardTitle,
} from "../_components/notice-card";
import { type GenerationFailure } from "./generation-run";
import { useReportFailure } from "./use-report-failure";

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

  useReportFailure(failure);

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
      description: t({
        description:
          "Under 'Connection lost': the app stopped getting updates on something being prepared, which may still be getting ready.",
        message: "It may still be working.",
      }),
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
