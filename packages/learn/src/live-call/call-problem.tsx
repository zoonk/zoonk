"use client";

import { Spinner } from "@zoonk/ui/components/spinner";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { TaskActions } from "../_components/task-layout";
import { TaskFrame, TaskMainButton, TaskMainLink } from "../shell/task-frame";
import { CallOffMessage } from "./call-off-message";
import { useRefusalCopy } from "./call-refusal-copy";
import { type LiveCallError } from "./live-call-lifecycle";

/** `limit` and `plusRequired` are the product's own to say. */
type CallProblemKind = Exclude<LiveCallError, "dropped" | "limit" | "plusRequired">;

function ProblemMessage({ text, title }: { text: string; title: string }) {
  return (
    <CallOffMessage title={title}>
      <p className="text-muted-foreground text-base leading-relaxed">{text}</p>
    </CallOffMessage>
  );
}

function ProblemWithBack({
  children,
  exitHref,
  secondary,
  title,
}: {
  children: ReactNode;
  exitHref: string;
  secondary?: ReactNode;
  title: string;
}) {
  const t = useExtracted();

  return (
    <TaskFrame
      exitHref={exitHref}
      footer={
        <TaskActions secondary={secondary}>
          <TaskMainLink href={exitHref}>{t("Back")}</TaskMainLink>
        </TaskActions>
      }
      headerTitle={title}
    >
      {children}
    </TaskFrame>
  );
}

export function CallProblem({
  error,
  exitHref,
  onRetry,
  secondary,
  title,
}: {
  error: CallProblemKind;
  exitHref: string;
  onRetry: () => void;
  /** Another way to do the same, beside the way on. */
  secondary?: ReactNode;
  title: string;
}) {
  const t = useExtracted();
  const copy = useRefusalCopy();

  if (error === "ended") {
    return (
      <ProblemWithBack exitHref={exitHref} secondary={secondary} title={title}>
        <ProblemMessage {...copy.ended} />
      </ProblemWithBack>
    );
  }

  if (error === "callsPaused") {
    return (
      <ProblemWithBack exitHref={exitHref} secondary={secondary} title={title}>
        <ProblemMessage {...copy.callsPaused} />
      </ProblemWithBack>
    );
  }

  if (error === "callInProgress") {
    return (
      <TaskFrame
        exitHref={exitHref}
        footer={
          <TaskActions secondary={secondary}>
            <TaskMainButton onClick={onRetry}>{t("Try again")}</TaskMainButton>
          </TaskActions>
        }
        headerTitle={title}
      >
        <ProblemMessage {...copy.callInProgress} />
      </TaskFrame>
    );
  }

  return (
    <TaskFrame
      exitHref={exitHref}
      footer={
        <TaskActions secondary={secondary}>
          <TaskMainButton onClick={onRetry}>{t("Try again")}</TaskMainButton>
        </TaskActions>
      }
      headerTitle={title}
    >
      <ProblemMessage
        text={t("This happens sometimes. Try again in a moment.")}
        title={t("The call didn’t connect")}
      />
    </TaskFrame>
  );
}

/** The live screen keeps its transcript while the call saves, so the end never reads as a drop. */
export function CallEndedStatus({
  onRetry,
  saving,
  state,
}: {
  onRetry: () => void;
  /** What the wait after the call is for. */
  saving: ReactNode;
  state: "failed" | "saving";
}) {
  const t = useExtracted();

  if (state === "saving") {
    return (
      <div className="flex min-h-11 items-center gap-3" data-slot="call-ended">
        <span
          aria-hidden="true"
          className="bg-secondary grid size-8 shrink-0 place-items-center rounded-full"
        >
          <Spinner className="size-4" />
        </span>
        <p className="flex min-w-0 flex-col">
          <span className="text-sm leading-5 font-medium">{t("Call ended")}</span>
          <span className="text-muted-foreground text-compact leading-snug">{saving}</span>
        </p>
      </div>
    );
  }

  return (
    <>
      <p className="text-sm" role="alert">
        {t("We couldn’t save the call.")}
      </p>
      <TaskActions>
        <TaskMainButton onClick={onRetry}>{t("Try again")}</TaskMainButton>
      </TaskActions>
    </>
  );
}
