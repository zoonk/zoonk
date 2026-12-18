"use client";

import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { EssaySkipButton } from "../essay/essay-skip-button";
import { type useFinishTask } from "../essay/use-finish-essay";
import { LearnLink } from "../learn-link";
import { TaskMainButton, TaskMainLink } from "../shell/task-frame";
import { type RefusedRewrite, RewriteButton } from "./writing-rewrite";

/**
 * The way on from a result. A whole answer is an hour's work, so its rewrite waits for another day
 * (the answer's own page offers it) unless it got no grade to learn from: too short, or zeroed.
 * Edits the device still holds keep the bar that brings them back. A finished block is done again,
 * never finished twice.
 */
export function ResultActions({
  closed,
  exitHref,
  finishing,
  onRewrite,
  refused,
  rewriting,
  ungraded,
  unsent,
}: {
  closed: boolean;
  exitHref: string;
  finishing: ReturnType<typeof useFinishTask>;
  onRewrite: () => void;
  refused: RefusedRewrite | null;
  rewriting: boolean;
  /** Zeroed or too short: no grade to learn from, so the rewrite is offered now. */
  ungraded: boolean;
  unsent: boolean;
}) {
  const t = useExtracted();

  if (closed) {
    return unsent || ungraded ? (
      <>
        <LearnLink
          className={cn(buttonVariants({ size: "xl", variant: "outline" }), "shrink-0")}
          href={exitHref}
        >
          {t("Done")}
        </LearnLink>
        <RewriteButton busy={rewriting} onRewrite={onRewrite} refused={refused} />
      </>
    ) : (
      <TaskMainLink href={exitHref}>{t("Done")}</TaskMainLink>
    );
  }

  if (!unsent && !ungraded) {
    return (
      <TaskMainButton busy={finishing.pending} onClick={() => void finishing.finish()}>
        {t("Continue")}
      </TaskMainButton>
    );
  }

  return (
    <>
      {unsent ? (
        <EssaySkipButton disabled={rewriting} finishing={finishing} />
      ) : (
        <Button
          busy={finishing.pending}
          className="shrink-0"
          disabled={rewriting}
          onClick={() => void finishing.finish()}
          size="xl"
          variant="outline"
        >
          {t("Continue")}
        </Button>
      )}
      <RewriteButton
        busy={rewriting}
        disabled={finishing.pending}
        onRewrite={onRewrite}
        refused={refused}
      />
    </>
  );
}
