"use client";

import { type CodeRunPhase } from "@zoonk/core/library/activities/programs/sandbox-contract";
import { Button } from "@zoonk/ui/components/button";
import { useTakingLong } from "@zoonk/ui/hooks/use-taking-long";
import { Play, RotateCcw } from "lucide-react";
import { useExtracted } from "next-intl";
import { ActivityBarAction } from "../_components/activity-bar-action";
import { type SandboxRuntimeStatus } from "./use-sandbox-runtime";

/** A warm run answers sooner, so its phases never flash. */
const PHASE_AFTER_MS = 400;

/** `notHere`: the host runs no code on our servers, as when someone tries their own lesson. */
export type ServerRunProblem = "notHere" | "offline" | "tooLong" | "unavailable";

/** A run that didn't happen through no fault of the program's, so Try again takes Run's place. */
function needsRetry({
  problem,
  runtimeStatus,
}: {
  problem: ServerRunProblem | null;
  runtimeStatus: SandboxRuntimeStatus;
}): boolean {
  return problem === "offline" || problem === "unavailable" || runtimeStatus === "failed";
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
    case "notHere":
      return {
        text: t("{runtime} code doesn’t run in a preview.", { runtime: runtimeName }),
        tone: "neutral",
      };
    case "offline":
      return {
        text: t("Running {runtime} code needs a connection.", { runtime: runtimeName }),
        tone: "neutral",
      };
    case "unavailable":
      return { text: t("We couldn’t run your code."), tone: "neutral" };
    case "tooLong":
      return {
        text: t("This program is too long to run. Shorten it and try again."),
        tone: "error",
      };
    case null:
      return runtimeStatus === "failed"
        ? {
            text: t("{runtime} didn’t load. Check your connection and try again.", {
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

type RunProps = {
  isRunning: boolean;
  onRetry: () => void;
  onRun: () => void;
  problem?: ServerRunProblem | null;
  runtimeStatus: SandboxRuntimeStatus;
};

/** Run as the screen's main action, where the learner's thumb is. */
export function SandboxRunAction({
  canRun,
  isRunning,
  onRetry,
  onRun,
  problem = null,
  runtimeStatus,
}: RunProps & { canRun: boolean }) {
  const t = useExtracted();
  const retries = needsRetry({ problem, runtimeStatus });

  return (
    <ActivityBarAction
      busy={isRunning}
      disabled={!canRun}
      onPress={retries ? onRetry : onRun}
      plays={!retries}
    >
      {retries ? t("Try again") : t("Run")}
    </ActivityBarAction>
  );
}

/** Run inside an explanation, whose main action is Continue. */
export function SandboxRunButton({
  hasRun,
  isRunning,
  onRetry,
  onRun,
  problem = null,
  runtimeStatus,
}: RunProps & { hasRun: boolean }) {
  const t = useExtracted();
  const retries = needsRetry({ problem, runtimeStatus });
  const Icon = retries ? RotateCcw : Play;

  return (
    <Button
      busy={isRunning}
      className="w-full"
      icon={<Icon aria-hidden="true" />}
      onClick={retries ? onRetry : onRun}
      size="lg"
      variant="outline"
    >
      {retries && t("Try again")}
      {!retries && (hasRun ? t("Run again") : t("Run"))}
    </Button>
  );
}
