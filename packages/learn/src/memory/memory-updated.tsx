"use client";

import {
  type MemoryChange,
  type MemoryChangeReference,
  type MemoryFactView,
} from "@zoonk/core/memory/memory-contract";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { BrainIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { FeedbackLine } from "../_components/feedback-line";
import { SENTENCE_WITH_ACTION_CLASS } from "../_utils/sentence-action";

/** `conflict`: a change was undone or changed since, so trying again can't help. */
export type MemoryUndoOutcome = "conflict" | "failed" | "undone";

type UndoStatus = MemoryUndoOutcome | "idle";

type MemoryFactSummary = Pick<MemoryFactView, "id" | "statement">;

type MemoryChangeSummary = Pick<MemoryChange, "action"> & {
  fact: MemoryFactSummary | null;
  previous: MemoryFactSummary | null;
};

export function toMemoryChangeReferences(changes: MemoryChangeSummary[]): MemoryChangeReference[] {
  return changes.map((change) => ({
    factId: change.fact?.id ?? null,
    previousFactId: change.previous?.id ?? null,
  }));
}

function ChangeText({ change, extra }: { change: MemoryChangeSummary; extra: number }) {
  const t = useExtracted();

  return (
    <>
      <FeedbackLine kind="memory" labelClassName="text-foreground font-medium">
        {change.fact && <bdi>{change.fact.statement}</bdi>}
        {change.fact && change.previous && " "}
        {change.previous && <del dir="auto">{change.previous.statement}</del>}
      </FeedbackLine>
      {extra > 0 && (
        <span>
          {" "}
          {t("{count, plural, one {and # more change} other {and # more changes}}", {
            count: extra,
          })}
        </span>
      )}
    </>
  );
}

function UndoResult({ status }: { status: "conflict" | "undone" }) {
  const t = useExtracted();

  if (status === "undone") {
    return <span>{t("Change undone")}</span>;
  }

  return <span className="text-destructive-text">{t("Couldn't undo. It changed since.")}</span>;
}

export function MemoryUpdated({
  changes,
  className,
  onUndo,
}: {
  changes: MemoryChangeSummary[];
  className?: string;
  onUndo: (changes: MemoryChangeReference[]) => Promise<MemoryUndoOutcome>;
}) {
  const t = useExtracted();
  const [status, setStatus] = useState<UndoStatus>("idle");
  const [isPending, startTransition] = useTransition();
  const [first] = changes;

  if (!first) {
    return null;
  }

  const undo = () => {
    setStatus("idle");

    startTransition(async () => {
      const { data: outcome } = await safeAsync(() =>
        untilNavigation(onUndo(toMemoryChangeReferences(changes))),
      );

      if (outcome === LEFT) {
        return;
      }

      setStatus(outcome ?? "failed");
    });
  };

  return (
    <div
      aria-live="polite"
      className={cn(
        "text-muted-foreground text-compact flex items-start gap-2 leading-5",
        className,
      )}
      data-slot="memory-updated"
      role="status"
    >
      <BrainIcon aria-hidden="true" className="mt-0.75 size-3.5 shrink-0" />

      <p className={cn("min-w-0 flex-1", SENTENCE_WITH_ACTION_CLASS)}>
        {status === "idle" || status === "failed" ? (
          <>
            <ChangeText change={first} extra={changes.length - 1} />
            <span aria-hidden="true">{" · "}</span>
            <Button busy={isPending} onClick={undo} variant="link">
              {t("Undo")}
            </Button>
            {status === "failed" && (
              <span className="text-destructive-text block">{t("Couldn't undo. Try again.")}</span>
            )}
          </>
        ) : (
          <UndoResult status={status} />
        )}
      </p>
    </div>
  );
}
