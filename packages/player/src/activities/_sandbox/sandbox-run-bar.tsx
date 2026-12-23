"use client";

import { type CodeRunPhase } from "@zoonk/core/library/activities/programs/sandbox-contract";
import { Button } from "@zoonk/ui/components/button";
import { useTakingLong } from "@zoonk/ui/hooks/use-taking-long";
import { cn } from "@zoonk/ui/lib/utils";
import { Code, Play, RotateCcw } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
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

/** In Run's place where the code can't run, so there's still a way on. */
export function SolutionButton({ onClick }: { onClick: () => void }) {
  const t = useExtracted();

  return (
    <Button
      className="w-full"
      icon={<Code aria-hidden="true" />}
      onClick={onClick}
      size="lg"
      variant="outline"
    >
      {t("Solution")}
    </Button>
  );
}

function SolutionToggle({
  onToggle,
  showsSolution,
}: {
  onToggle: () => void;
  showsSolution: boolean;
}) {
  const t = useExtracted();

  return (
    <Button
      className="w-full"
      icon={<Code aria-hidden="true" />}
      onClick={onToggle}
      size="lg"
      variant="outline"
    >
      <span className="grid *:col-start-1 *:row-start-1">
        <span className={cn(!showsSolution && "invisible")}>{t("Show your code")}</span>
        <span className={cn(showsSolution && "invisible")}>{t("Show working code")}</span>
      </span>
    </Button>
  );
}

export function SandboxRunBar({
  canRun = true,
  hasRun,
  isLocked,
  isRunning,
  isExploring,
  onReset,
  onRetry,
  onRun,
  problem = null,
  runtimeStatus,
  solution,
  primary = false,
  notice,
}: {
  canRun?: boolean;
  hasRun: boolean;
  isLocked: boolean;
  isRunning: boolean;
  isExploring: boolean;
  onReset?: () => void;
  onRetry: () => void;
  onRun: () => void;
  problem?: ServerRunProblem | null;
  runtimeStatus: SandboxRuntimeStatus;
  primary?: boolean;
  notice?: ReactNode;
  solution?: { available: boolean; showsSolution: boolean; onToggle: () => void };
}) {
  const t = useExtracted();

  const swapped = Boolean(solution?.available);

  return (
    <div className="grid grid-cols-1 *:col-start-1 *:row-start-1">
      <div
        className={cn("flex flex-wrap items-center gap-2", swapped && "invisible")}
        inert={swapped}
      >
        {notice ??
          (needsRetry({ problem, runtimeStatus }) ? (
            <Button
              className="flex-1"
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
              className="flex-1"
              busy={isRunning}
              disabled={isLocked || !canRun || isRunning}
              icon={<Play aria-hidden="true" />}
              onClick={onRun}
              size="lg"
              variant={primary && !isLocked ? "default" : "outline"}
            >
              {isExploring && hasRun ? t("Run again") : t("Run")}
            </Button>
          ))}
        {solution && !notice && (
          <Button
            aria-label={t("Start over")}
            disabled={isLocked || isRunning || !onReset}
            onClick={onReset}
            size="icon-lg"
            variant="outline"
          >
            <RotateCcw aria-hidden="true" />
          </Button>
        )}
      </div>
      {solution && (
        <div className={cn(!swapped && "invisible")} inert={!swapped}>
          <SolutionToggle {...solution} />
        </div>
      )}
    </div>
  );
}
