"use client";

import { type CodeRunPhase } from "@zoonk/core/library/activities/programs/sandbox-contract";
import { Button } from "@zoonk/ui/components/button";
import { useTakingLong } from "@zoonk/ui/hooks/use-taking-long";
import { cn } from "@zoonk/ui/lib/utils";
import { Play, RotateCcw } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { type SandboxRuntimeStatus } from "./use-sandbox-runtime";

/** A warm run answers sooner, so its phases never flash. */
const PHASE_AFTER_MS = 400;

export type ServerRunProblem = "offline" | "tooLong" | "unavailable";

/** A run that didn't happen through no fault of the program's, so Try again takes Run's place. */
function needsRetry({
  problem,
  runtimeStatus,
}: {
  problem: ServerRunProblem | null;
  runtimeStatus: SandboxRuntimeStatus;
}): boolean {
  return (problem !== null && problem !== "tooLong") || runtimeStatus === "failed";
}

export type RunProblem = { text: string; tone: "error" | "neutral" };

/**
 * Why the last run didn't happen, for the one ⊗ row under Run: the program's length is the
 * learner's to fix; the connection, our servers and a runtime that didn't load are ours.
 */
export function useRunProblem({
  problem,
  runtimeName,
  runtimeStatus,
}: {
  problem: ServerRunProblem | null;
  runtimeName: string;
  runtimeStatus: SandboxRuntimeStatus;
}): RunProblem | null {
  const t = useExtracted();

  switch (problem) {
    case "offline":
      return {
        text: t("Running {runtime} code needs a connection.", { runtime: runtimeName }),
        tone: "neutral",
      };
    case "unavailable":
      return { text: t("We couldn't run your code."), tone: "neutral" };
    case "tooLong":
      return {
        text: t("This program is too long to run. Shorten it and try again."),
        tone: "error",
      };
    case null:
      return runtimeStatus === "failed"
        ? {
            text: t("{runtime} didn't load. Check your connection and try again.", {
              runtime: runtimeName,
            }),
            tone: "neutral",
          }
        : null;
    default:
      return problem satisfies never;
  }
}

/**
 * What a run is doing, once it has taken long enough to notice, for the place its result will
 * appear, in words short enough for half a phone's width at any text size. A run on this device waits only for its runtime to load; one on our servers names its
 * phase.
 */
export function useRunStatus({
  isRunning,
  phase,
  runtimeStatus,
}: {
  isRunning: boolean;
  phase?: CodeRunPhase;
  runtimeStatus: SandboxRuntimeStatus;
}): string | null {
  const t = useExtracted();
  const isSlow = useTakingLong({ active: isRunning, afterMs: PHASE_AFTER_MS });
  const current = phase ?? (runtimeStatus === "loading" ? "starting" : "running");

  if (!isRunning || !isSlow) {
    return null;
  }

  switch (current) {
    case "starting":
      return t({
        description: "In a code exercise's output box while the program is being started.",
        message: "Starting…",
      });
    case "compiling":
      return t({
        description: "In a code exercise's output box while the program is being compiled.",
        message: "Compiling…",
      });
    case "running":
      return t({
        description: "In a code exercise's output box while the program runs.",
        message: "Running…",
      });
    default:
      return current satisfies never;
  }
}

/** What takes Start over's place once the answer is checked, such as the working code after a miss. */
export type RunBarSwap = { content: ReactNode; isShown: boolean };

/**
 * Start over's place, laid out with what can take it, each unseen and out of reach while the other
 * shows, so the place keeps the room of the taller one and nothing moves when they trade.
 */
function ResetPlace({
  isLocked,
  isRunning,
  onReset,
  swap,
}: {
  isLocked: boolean;
  isRunning: boolean;
  onReset?: () => void;
  swap?: RunBarSwap;
}) {
  const t = useExtracted();
  const isSwapped = swap?.isShown ?? false;

  if (!onReset && !isSwapped) {
    return null;
  }

  return (
    <div className="grid max-w-full *:col-start-1 *:row-start-1 *:self-start *:justify-self-stretch [&>div>button]:w-full">
      {onReset && (
        <Button
          aria-hidden={isSwapped || undefined}
          className={cn(isSwapped && "invisible")}
          disabled={isLocked || isRunning}
          focusableWhenDisabled
          icon={<RotateCcw aria-hidden="true" />}
          inert={isSwapped}
          onClick={onReset}
          size="lg"
          variant="outline"
        >
          {t("Start over")}
        </Button>
      )}

      {swap && (
        <div
          aria-hidden={!isSwapped || undefined}
          className={cn("max-w-full", !isSwapped && "invisible")}
          inert={!isSwapped}
        >
          {swap.content}
        </div>
      )}
    </div>
  );
}

/**
 * Run, then Start over once there's something to undo, so Run never moves. A checked board keeps
 * the bar it had, Try again included, locked, so the bar keeps its rows at any text size; `swap`
 * takes Start over's place then. What a run does and why one didn't happen read below the bar,
 * where its result appears.
 */
export function SandboxRunBar({
  canRun = true,
  hasRun,
  isLocked = false,
  isRunning,
  isExploring,
  onReset,
  onRetry,
  onRun,
  problem = null,
  runtimeStatus,
  swap,
}: {
  canRun?: boolean;
  hasRun: boolean;
  isLocked?: boolean;
  isRunning: boolean;
  isExploring: boolean;
  onReset?: () => void;
  onRetry: () => void;
  onRun: () => void;
  problem?: ServerRunProblem | null;
  runtimeStatus: SandboxRuntimeStatus;
  swap?: RunBarSwap;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-wrap items-center gap-2 *:grow">
      {needsRetry({ problem, runtimeStatus }) ? (
        <Button
          disabled={isLocked}
          icon={<RotateCcw aria-hidden="true" />}
          onClick={onRetry}
          size="lg"
          variant="outline"
        >
          {t("Try again")}
        </Button>
      ) : (
        <Button
          busy={isRunning}
          disabled={isLocked || !canRun || isRunning}
          icon={<Play aria-hidden="true" />}
          onClick={onRun}
          size="lg"
          variant="outline"
        >
          {isExploring && hasRun ? t("Run again") : t("Run")}
        </Button>
      )}

      <ResetPlace isLocked={isLocked} isRunning={isRunning} onReset={onReset} swap={swap} />
    </div>
  );
}
