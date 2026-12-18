"use client";

import { type GoalRebuild } from "@zoonk/core/goals/country-contract";
import { Button } from "@zoonk/ui/components/button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { LockIcon, RotateCcwIcon, TriangleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { CreateAccountLink } from "../_components/create-account-link";
import {
  NoticeCard,
  NoticeCardActions,
  NoticeCardContent,
  NoticeCardDescription,
  NoticeCardLeading,
  NoticeCardTitle,
} from "../_components/notice-card";
import { useChangeSaveFailed } from "../_components/save-error";
import { StatusRegion } from "../_components/status-region";
import { usePlanScreen } from "./plan-context";

/** A rebuild that stopped: its run broke, or the learner's allowance refused it. */
export type StoppedRebuild = Exclude<GoalRebuild, "none" | "preparing">;

export function isStoppedRebuild(rebuild: GoalRebuild): rebuild is StoppedRebuild {
  return rebuild !== "none" && rebuild !== "preparing";
}

/** One set of words for new lessons on their way, on the Plan and on Today alike. */
export function useRebuildWords() {
  const t = useExtracted();

  return {
    failed: { body: t("Your plan is as it was."), title: t("Your new plan couldn’t be made") },
    limitReached: {
      body: t("You’ve reached your limit."),
      title: t("Your new plan couldn’t be made"),
    },
    preparing: {
      body: t("Keep studying this one until then."),
      title: t("Getting your new plan ready"),
    },
    signUpRequired: { body: null, title: t("Your new plan needs a free account") },
  } satisfies Record<Exclude<GoalRebuild, "none">, { body: string | null; title: string }>;
}

/** A broken run warns; a refusal is a limit, drawn as every limit is. */
export function StoppedRebuildMark({
  className,
  rebuild,
}: {
  className?: string;
  rebuild: StoppedRebuild;
}) {
  return rebuild === "failed" ? (
    <TriangleAlertIcon aria-hidden="true" className={cn("text-warning", className)} />
  ) : (
    <LockIcon aria-hidden="true" className={className} />
  );
}

/** A guest's way on is an account, which starts the new plan; anyone else tries again. */
export function StoppedRebuildAction({
  onRetry,
  rebuild,
  retrying,
}: {
  onRetry: () => void;
  rebuild: StoppedRebuild;
  retrying: boolean;
}) {
  return rebuild === "signUpRequired" ? (
    <CreateAccountLink />
  ) : (
    <RebuildRetryButton onRetry={onRetry} retrying={retrying} />
  );
}

function PreparingNotice() {
  const { preparing } = useRebuildWords();

  return (
    <NoticeCard>
      <NoticeCardLeading className="text-muted-foreground">
        <Spinner className="size-4" />
      </NoticeCardLeading>
      <NoticeCardContent>
        <NoticeCardTitle>{preparing.title}</NoticeCardTitle>
        <NoticeCardDescription>{preparing.body}</NoticeCardDescription>
      </NoticeCardContent>
    </NoticeCard>
  );
}

function RebuildRetryButton({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  const t = useExtracted();

  return (
    <form action={onRetry} className="contents">
      <Button
        busy={retrying}
        icon={<RotateCcwIcon aria-hidden="true" />}
        size="sm"
        type="submit"
        variant="outline"
      >
        {t("Try again")}
      </Button>
    </form>
  );
}

function StoppedNotice({
  onRetry,
  rebuild,
}: {
  onRetry: () => Promise<boolean>;
  rebuild: StoppedRebuild;
}) {
  const words = useRebuildWords()[rebuild];
  const [retrying, startRetry] = useTransition();
  const saveFailed = useChangeSaveFailed();

  const retry = () => {
    startRetry(async () => {
      const { data: started } = await safeAsync(() => untilNavigation(onRetry()));

      if (started === LEFT) {
        return;
      }

      if (!started) {
        saveFailed();
      }
    });
  };

  return (
    <NoticeCard>
      <NoticeCardLeading className="text-muted-foreground">
        <StoppedRebuildMark rebuild={rebuild} />
      </NoticeCardLeading>
      <NoticeCardContent>
        <NoticeCardTitle>{words.title}</NoticeCardTitle>
        {words.body && <NoticeCardDescription>{words.body}</NoticeCardDescription>}
        <NoticeCardActions>
          <StoppedRebuildAction onRetry={retry} rebuild={rebuild} retrying={retrying} />
        </NoticeCardActions>
      </NoticeCardContent>
    </NoticeCard>
  );
}

/**
 * While the goal's new lessons are written, the old plan stays fully usable. The line that says
 * they're ready shows only on the visit that saw them being written.
 */
export function PlanRebuildNotice({ className }: { className?: string }) {
  const t = useExtracted();
  const owed = usePlanScreen().goal.rebuild;
  const rebuild = owed?.state ?? "none";
  const [seen, setSeen] = useState(rebuild);

  if (rebuild !== "none" && seen !== rebuild) {
    setSeen(rebuild);
  }

  const ready = rebuild === "none" && seen === "preparing";

  return (
    <StatusRegion className={className}>
      {rebuild === "preparing" && <PreparingNotice />}
      {isStoppedRebuild(rebuild) && owed && (
        <StoppedNotice onRetry={owed.onRetry} rebuild={rebuild} />
      )}
      {ready && <p className="text-muted-foreground text-sm">{t("Your new plan is ready.")}</p>}
    </StatusRegion>
  );
}
