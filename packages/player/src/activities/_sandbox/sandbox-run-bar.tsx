"use client";

import { type CodeRunPhase } from "@zoonk/core/library/activities/programs/sandbox-contract";
import { Button } from "@zoonk/ui/components/button";
import { useTakingLong } from "@zoonk/ui/hooks/use-taking-long";
import { Play, RotateCcw } from "lucide-react";
import { useExtracted } from "next-intl";
import { RunFailure } from "./run-failure";
import { type SandboxRuntimeStatus } from "./use-sandbox-runtime";

/** A warm run answers sooner, so its phases never flash. */
const PHASE_AFTER_MS = 400;

/** Why a run on our servers didn't come back: the connection, the server, or a program too long. */
export type ServerRunProblem = "offline" | "tooLong" | "unavailable";

function useProblemText({
  problem,
  runtimeName,
  runtimeStatus,
}: {
  problem: ServerRunProblem | null;
  runtimeName: string;
  runtimeStatus: SandboxRuntimeStatus;
}): string | null {
  const t = useExtracted();

  if (problem === "offline") {
    return t("Running {runtime} code needs a connection.", { runtime: runtimeName });
  }

  if (problem === "unavailable") {
    return t("We couldn't run your code.");
  }

  if (problem === "tooLong") {
    return t("This program is too long to run. Shorten it and try again.");
  }

  return runtimeStatus === "failed"
    ? t("{runtime} didn't load. Check your connection and try again.", { runtime: runtimeName })
    : null;
}

function usePhaseText({
  phase,
  runtimeName,
}: {
  phase: CodeRunPhase;
  runtimeName: string;
}): string {
  const t = useExtracted();

  switch (phase) {
    case "starting":
      return t("Getting {runtime} ready…", { runtime: runtimeName });
    case "compiling":
      return t("Compiling your code…");
    case "running":
      return t("Running your code…");
    default:
      return phase satisfies never;
  }
}

function StatusLine({ children }: { children: string }) {
  return (
    <p aria-live="polite" className="text-muted-foreground text-xs">
      {children}
    </p>
  );
}

function PhaseLine({
  isRunning,
  phase,
  runtimeName,
}: {
  isRunning: boolean;
  phase: CodeRunPhase;
  runtimeName: string;
}) {
  const isSlow = useTakingLong({ active: isRunning, afterMs: PHASE_AFTER_MS });
  const text = usePhaseText({ phase, runtimeName });

  return isSlow ? <StatusLine>{text}</StatusLine> : null;
}

/**
 * `phase` is set for a language our servers run: what the run is doing, shown once it takes a
 * moment. `problem` says why the last of those runs didn't come back, in place of Run, except for a
 * program too long to run: running it again can't help until the learner shortens it.
 */
export function SandboxRunBar({
  canRun = true,
  hasRun,
  isRunning,
  isExploring,
  onReset,
  onRetry,
  onRun,
  phase,
  problem = null,
  runtimeName,
  runtimeStatus,
}: {
  canRun?: boolean;
  hasRun: boolean;
  isRunning: boolean;
  isExploring: boolean;
  onReset?: () => void;
  onRetry: () => void;
  onRun: () => void;
  phase?: CodeRunPhase;
  problem?: ServerRunProblem | null;
  runtimeName: string;
  runtimeStatus: SandboxRuntimeStatus;
}) {
  const t = useExtracted();
  const problemText = useProblemText({ problem, runtimeName, runtimeStatus });

  if (problemText && problem !== "tooLong") {
    return (
      <div className="flex flex-col gap-2" role="alert">
        <RunFailure tone="neutral">{problemText}</RunFailure>
        <Button
          className="self-start"
          icon={<RotateCcw aria-hidden="true" />}
          onClick={onRetry}
          size="lg"
          variant="outline"
        >
          {t("Try again")}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      {problemText && (
        <RunFailure role="alert" tone="error">
          {problemText}
        </RunFailure>
      )}

      <div className="flex items-center gap-2">
        {onReset && (
          <Button
            disabled={isRunning}
            focusableWhenDisabled
            icon={<RotateCcw aria-hidden="true" />}
            onClick={onReset}
            size="lg"
            variant="outline"
          >
            {t("Start over")}
          </Button>
        )}

        <Button
          busy={isRunning}
          disabled={!canRun || isRunning}
          icon={<Play aria-hidden="true" />}
          onClick={onRun}
          size="lg"
          variant="outline"
        >
          {isExploring && hasRun ? t("Run again") : t("Run")}
        </Button>
      </div>

      {runtimeStatus === "loading" && (
        <StatusLine>
          {t("Getting {runtime} ready. This takes a few seconds the first time.", {
            runtime: runtimeName,
          })}
        </StatusLine>
      )}

      {phase && <PhaseLine isRunning={isRunning} phase={phase} runtimeName={runtimeName} />}
    </div>
  );
}
