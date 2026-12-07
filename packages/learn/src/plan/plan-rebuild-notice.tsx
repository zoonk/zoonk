"use client";

import { Button } from "@zoonk/ui/components/button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { safeAsync } from "@zoonk/utils/error";
import { RotateCcwIcon, TriangleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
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

/** One set of words for new lessons on their way, on the Plan and on Today alike. */
export function useRebuildWords() {
  const t = useExtracted();

  return {
    failed: { body: t("Your plan is as it was."), title: t("Your new plan couldn't be made") },
    preparing: {
      body: t("Keep studying this one until then."),
      title: t("Getting your new plan ready"),
    },
  };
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

export function RebuildRetryButton({
  onRetry,
  retrying,
}: {
  onRetry: () => void;
  retrying: boolean;
}) {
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

function FailedNotice({
  onRetried,
  onRetry,
}: {
  onRetried: () => void;
  onRetry: () => Promise<boolean>;
}) {
  const { failed } = useRebuildWords();
  const [retrying, startRetry] = useTransition();
  const saveFailed = useChangeSaveFailed();

  const retry = () => {
    startRetry(async () => {
      const { data: started } = await safeAsync(onRetry);

      startRetry(() => {
        if (!started) {
          saveFailed();
        }

        if (started) {
          onRetried();
        }
      });
    });
  };

  return (
    <NoticeCard>
      <NoticeCardLeading>
        <TriangleAlertIcon />
      </NoticeCardLeading>
      <NoticeCardContent>
        <NoticeCardTitle>{failed.title}</NoticeCardTitle>
        <NoticeCardDescription>{failed.body}</NoticeCardDescription>
        <NoticeCardActions>
          <RebuildRetryButton onRetry={retry} retrying={retrying} />
        </NoticeCardActions>
      </NoticeCardContent>
    </NoticeCard>
  );
}

/**
 * While a new country's or audience's plan is prepared, the old one stays fully usable. The line that says it's
 * ready shows only on the visit that saw it being prepared.
 */
export function PlanRebuildNotice({ className }: { className?: string }) {
  const t = useExtracted();
  const { audience, contentCountry } = usePlanScreen().goal;
  // A new country and a new audience share the goal's one rebuild.
  const owner = contentCountry ?? audience;
  const saved = contentCountry?.rebuild ?? audience?.rebuild ?? "none";
  const [retried, setRetried] = useState(false);

  // A retry shows as preparing at once, until the goal read again says how it's going.
  if (retried && saved !== "failed") {
    setRetried(false);
  }

  const rebuild = retried ? "preparing" : saved;
  const [seen, setSeen] = useState(rebuild);

  if (rebuild !== "none" && seen !== rebuild) {
    setSeen(rebuild);
  }

  const ready = rebuild === "none" && seen === "preparing";

  return (
    <StatusRegion className={className}>
      {rebuild === "preparing" && <PreparingNotice />}
      {rebuild === "failed" && owner && (
        <FailedNotice onRetried={() => setRetried(true)} onRetry={owner.onRetry} />
      )}
      {ready && <p className="text-muted-foreground text-sm">{t("Your new plan is ready.")}</p>}
    </StatusRegion>
  );
}
