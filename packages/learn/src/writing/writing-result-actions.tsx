"use client";

import { type WritingPrompt } from "@zoonk/core/exams/essays/writing-contract";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { EssaySkipButton } from "../essay/essay-skip-button";
import { type useFinishTask } from "../essay/use-finish-essay";
import { LearnLink } from "../learn-link";
import { TaskMainButton, TaskMainLink } from "../shell/task-frame";
import { type NextStep } from "./next-step";
import { type RefusedRewrite, RewriteButton } from "./writing-rewrite";

/**
 * The way on from a result. A whole answer is an hour's work, so its rewrite waits for another day
 * (the answer's own page offers it) unless it got no grade to learn from: too short, or zeroed.
 * Edits the device still holds keep the bar that brings them back.
 */
export function ResultActions({
  closed,
  exitHref,
  finishing,
  onRewrite,
  refused,
  rewriting,
  step,
  unit,
  unsent,
}: {
  closed: boolean;
  exitHref: string;
  finishing: ReturnType<typeof useFinishTask>;
  onRewrite: () => void;
  refused: RefusedRewrite | null;
  rewriting: boolean;
  step: NextStep["kind"];
  unit: WritingPrompt["unit"];
  unsent: boolean;
}) {
  const t = useExtracted();
  const ungraded = step === "short" || step === "zero";
  const complete = step === "done" || step === "corrections";
  const onlyContinues = complete || (unit === "answer" && !ungraded);

  if (closed) {
    return unsent ? (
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

  if (!unsent && onlyContinues) {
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
