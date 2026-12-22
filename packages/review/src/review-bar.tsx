"use client";

import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { cn } from "@zoonk/ui/lib/utils";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useActionState, useState } from "react";

/** Resolves to what the person reads when it couldn't, in their language, or null. */
export type ReviewStep = () => Promise<string | null>;

/**
 * A phone's bar grows only its own children, and these sit in a form or a slot out of its reach:
 * the main action fills its line, and the others do when they share one it left.
 */
const FILL_LINE_CLASS = "max-lg:*:grow";
const OWN_LINE_CLASS = "max-lg:*:basis-full";

/** Runs one step at a time and says what went wrong with the one pressed last. */
function useStep({
  failed,
  onPress,
  run,
}: {
  failed: string;
  onPress: () => void;
  run: ReviewStep;
}) {
  return useActionState(async (): Promise<string | null> => {
    onPress();

    // oxlint-disable-next-line zoonk/no-silent-catch -- The bar says it failed; the server reports its own errors.
    const result = await untilNavigation(run()).catch(() => failed);
    return result === LEFT ? null : result;
  }, null);
}

/**
 * A review's one decision, in the shared bottom bar: turn it down, then approve it. `instead` takes
 * approving's place while the person can't, such as before they have a passkey, and `finish`
 * completes what they approved before a crash. What a press couldn't do shows in the bar's note.
 */
export function ReviewBar({
  approve,
  failed,
  finish,
  instead,
  isStacked = false,
  reject,
  waiting,
}: {
  approve?: { label: React.ReactNode; run: ReviewStep };
  /** Said when a step breaks. */
  failed: string;
  finish?: { label: string; run: ReviewStep };
  instead?: React.ReactNode;
  /** On a phone, approving takes a line of its own, for labels too long to share one. */
  isStacked?: boolean;
  reject?: React.ReactNode;
  /** Why approving can't start yet; the button shows, unavailable. */
  waiting?: React.ReactNode;
}) {
  // The note speaks for the step pressed last, so an older one's message never hides it.
  const [pressed, setPressed] = useState<"approve" | "finish">("approve");

  const [approveProblem, approveAction, isApproving] = useStep({
    failed,
    onPress: () => setPressed("approve"),
    run: async () => (await approve?.run()) ?? null,
  });

  const [finishProblem, finishAction, isFinishing] = useStep({
    failed,
    onPress: () => setPressed("finish"),
    run: async () => (await finish?.run()) ?? null,
  });

  const problem = pressed === "finish" ? finishProblem : approveProblem;
  const stacked = isStacked || (finish !== undefined && approve !== undefined);
  const mainClass = cn("contents", FILL_LINE_CLASS, stacked && OWN_LINE_CLASS);
  const otherClass = cn("contents", stacked && "max-lg:**:data-[slot=button]:grow");

  return (
    <BottomBar
      note={
        problem ? (
          <p className="text-destructive-text" role="alert">
            {problem}
          </p>
        ) : (
          waiting
        )
      }
    >
      <BottomBarActions>
        {reject && <div className={otherClass}>{reject}</div>}

        {finish && approve && (
          <form action={finishAction} className={otherClass}>
            <Button busy={isFinishing} size="xl" type="submit" variant="outline">
              {finish.label}
            </Button>
          </form>
        )}

        {approve && instead && <div className={mainClass}>{instead}</div>}

        {approve && !instead && (
          <form action={approveAction} className={mainClass}>
            <EnterButton
              busy={isApproving}
              disabled={Boolean(waiting)}
              enter={waiting ? "off" : "bound"}
              size="xl"
              type="submit"
            >
              {approve.label}
            </EnterButton>
          </form>
        )}

        {finish && !approve && (
          <form action={finishAction} className={mainClass}>
            <EnterButton busy={isFinishing} size="xl" type="submit">
              {finish.label}
            </EnterButton>
          </form>
        )}
      </BottomBarActions>
    </BottomBar>
  );
}
