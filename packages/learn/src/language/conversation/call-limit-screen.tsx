"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import {
  type CallLimit,
  useCallLimitLine,
  useLiveLimit,
} from "../../_components/help-limit-notice";
import { SignUpMainAction, SubscribeMainAction } from "../../_components/subscribe-gate";
import { TaskActions } from "../../_components/task-layout";
import { CallOffMessage } from "../../live-call/call-off-message";
import { TaskFrame, TaskMainButton, TaskMainLink } from "../../shell/task-frame";
import { useCallLimitTitle } from "./call-limit-message";

const REACHED: CallLimit = { period: "day", tier: "plus" };

/**
 * As a lesson's limit screen is: what ran out, when it comes back, and its one way on in the bar.
 * Once the day comes, that way on is to try again, and the server decides again.
 */
export function CallLimitScreen({
  exitHref,
  limit: known,
  onRetry,
  title,
}: {
  exitHref: string;
  /** Null when the server didn't say which limit. */
  limit: CallLimit | null;
  onRetry: () => void;
  title: string;
}) {
  const t = useExtracted();
  const limit = known ?? REACHED;
  const { line, provisional } = useCallLimitLine(limit);
  const opened = useLiveLimit(limit) === null;
  const limitTitle = useCallLimitTitle(limit);

  return (
    <TaskFrame
      exitHref={exitHref}
      footer={
        <>
          {opened && (
            <TaskActions>
              <TaskMainButton onClick={onRetry}>{t("Try again")}</TaskMainButton>
            </TaskActions>
          )}
          {!opened && limit.tier === "guest" && <SignUpMainAction />}
          {!opened && limit.tier === "free" && <SubscribeMainAction />}
          {!opened && limit.tier === "plus" && (
            <TaskActions>
              <TaskMainLink href={exitHref}>{t("Back")}</TaskMainLink>
            </TaskActions>
          )}
        </>
      }
      headerTitle={title}
    >
      <CallOffMessage title={limitTitle}>
        {line && (
          <p
            className={cn(
              "text-muted-foreground text-base leading-relaxed",
              provisional && "invisible",
            )}
          >
            {line}
          </p>
        )}
      </CallOffMessage>
    </TaskFrame>
  );
}
