"use client";

import {
  type ProgramLanguage,
  isSandboxLanguage,
} from "@zoonk/core/library/activities/programs/program-languages";
import { PROGRAM_TIME_LIMIT_MS } from "@zoonk/core/library/activities/programs/program-limits";
import { type OutputRange, ProgramOutput } from "@zoonk/learn/code/program-output";
import { SidewaysScroll } from "@zoonk/ui/components/sideways-scroll";
import { cn } from "@zoonk/ui/lib/utils";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { useExtracted } from "next-intl";
import { ACTIVITY_BOX_CLASS } from "../_components/activity-canvas";
import { RunFailure, RunText } from "../_sandbox/run-failure";
import { type ProgramRun } from "../_sandbox/run-program";
import { type RunProblem } from "../_sandbox/sandbox-run-bar";
import {
  displayedOutput,
  hasPythonSyntaxHint,
  outputDifference,
  sameOutput,
} from "./code-runner-program";

/**
 * What a run is doing (`status`) covers the last output, in its room, until the new one comes, and
 * wraps at the cell's width rather than scrolling with the output.
 */
function OutputCell({
  children,
  className,
  label,
  status,
}: {
  children: React.ReactNode;
  className?: string;
  label: string;
  status?: string | null;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5 px-3 py-3", className)}>
      <p className="text-muted-foreground text-xs font-medium">{label}</p>

      <div aria-live={status === undefined ? undefined : "polite"} className="grid grid-cols-1">
        <div className={cn("min-w-0 [grid-area:1/1]", status && "invisible")}>{children}</div>

        {status && (
          <p className="text-muted-foreground text-sm leading-6 [grid-area:1/1]">{status}</p>
        )}
      </div>
    </div>
  );
}

/** Our servers stop a program's build and its run at different limits, so a time can't be named. */
function useTimeoutText(language: ProgramLanguage): string {
  const t = useExtracted();

  if (isSandboxLanguage(language)) {
    return t("Stopped because it took too long. Is there a loop that never ends?");
  }

  return t("Stopped after {seconds} seconds. Is there a loop that never ends?", {
    seconds: String(PROGRAM_TIME_LIMIT_MS[language] / MS_PER_SECOND),
  });
}

function StopNotice({ language, run }: { language: ProgramLanguage; run: ProgramRun }) {
  const t = useExtracted();
  const timeoutText = useTimeoutText(language);

  const message = (() => {
    if (run.stop === "error" && run.error) {
      const { line, message: error } = run.error;
      const code = () => <RunText>{error}</RunText>;

      if (language === "python" && line !== null && hasPythonSyntaxHint(error)) {
        return t.rich(
          "Line {line}. Check the punctuation and matching quotes on this line. <error></error>",
          { error: code, line: String(line) },
        );
      }

      return line === null
        ? code()
        : t.rich("Line {line}: <error></error>", { error: code, line: String(line) });
    }

    if (run.stop === "timeout") {
      return timeoutText;
    }

    if (run.stop === "tooMuchOutput") {
      return t("Stopped because it printed too much. Is there a loop that never ends?");
    }

    return null;
  })();

  if (!message) {
    return null;
  }

  return (
    <RunFailure role="status" tone="error">
      {message}
    </RunFailure>
  );
}

function PrintedOutput({
  difference,
  hasTarget,
  matches,
  run,
}: {
  difference?: OutputRange | null;
  hasTarget: boolean;
  matches: boolean;
  run: ProgramRun | null;
}) {
  const t = useExtracted();

  if (run === null) {
    return <p className="text-muted-foreground text-sm leading-6">{t("Run the code to see it")}</p>;
  }

  if (run.output.trim() === "") {
    return <p className="text-muted-foreground text-sm leading-6">{t("Nothing printed")}</p>;
  }

  return (
    <ProgramOutput
      className={cn(hasTarget && (matches ? "text-success-text" : "text-destructive-text"))}
      difference={difference}
      text={displayedOutput(run.output)}
    />
  );
}

function ErrorOutput({ run }: { run: ProgramRun }) {
  const t = useExtracted();

  if (!run.errorOutput || (run.error?.line ?? null) !== null) {
    return null;
  }

  return (
    <SidewaysScroll label={t("Error")}>
      <pre className="text-muted-foreground min-w-max font-mono text-xs whitespace-pre">
        {run.errorOutput}
      </pre>
    </SidewaysScroll>
  );
}

/**
 * `output` is `hidden` while the working code, which didn't print it, shows, keeping its room, and
 * `none` once the solution is revealed with no run of the learner's to show.
 */
function OutputComparison({
  expected,
  output,
  isNeutral,
  isStale,
  run,
  showsDifference,
  status,
}: {
  expected: string | null;
  output: "hidden" | "none" | "shown";
  isNeutral: boolean;
  isStale: boolean;
  run: ProgramRun | null;
  showsDifference: boolean;
  status: string | null;
}) {
  const t = useExtracted();
  const comparesCells = expected !== null && output !== "none";

  const difference =
    showsDifference && run?.stop === "done" && expected !== null
      ? outputDifference({ expected, output: displayedOutput(run.output) })
      : null;

  return (
    <div
      className={cn(
        ACTIVITY_BOX_CLASS,
        "grid grid-cols-1 overflow-hidden",
        comparesCells && "@md:grid-cols-2",
      )}
    >
      {output !== "none" && (
        <OutputCell
          className={cn(isStale && run && "opacity-60")}
          label={t("Output")}
          status={status}
        >
          <div className={cn(output === "hidden" && "invisible")}>
            <PrintedOutput
              difference={difference?.output}
              hasTarget={expected !== null && !isNeutral}
              matches={
                run?.stop === "done" && expected !== null && sameOutput(run.output, expected)
              }
              run={run}
            />
          </div>
        </OutputCell>
      )}

      {expected !== null && (
        <OutputCell
          className={cn(comparesCells && "border-t @md:border-t-0 @md:border-l")}
          label={t("Expected")}
        >
          <ProgramOutput difference={difference?.expected} text={expected} />
        </OutputCell>
      )}
    </div>
  );
}

/** A run answers the note, which comes back only if the code or input changes again after it. */
function RunNote({
  changed,
  isForOwnInput,
  isStale,
}: {
  changed: "code" | "input";
  isForOwnInput: boolean;
  isStale: boolean;
}) {
  const t = useExtracted();

  const note = (() => {
    if (isStale) {
      return changed === "input"
        ? t("You changed the input. Run it again to see the new output.")
        : t("You changed the code. Run it again to see the new output.");
    }

    return isForOwnInput
      ? t("This output is for your input. Reset the input to check your answer.")
      : null;
  })();

  return note && <p className="text-muted-foreground text-xs">{note}</p>;
}

function outputShown({
  revealed,
  run,
  showsSolution,
}: {
  revealed: boolean;
  run: ProgramRun | null;
  showsSolution: boolean;
}) {
  if (revealed && run === null) {
    return "none";
  }

  return showsSolution ? "hidden" : "shown";
}

/**
 * `changed` is what the learner changed since the last run. A run on their own input
 * (`isForOwnInput`) is shown as it is, never against the expected output, and so is everything once
 * the learner asked for the solution (`revealed`) or while it shows (`showsSolution`).
 */
export function CodeRunnerOutput({
  changed,
  expectedOutput,
  isForOwnInput,
  isRunning,
  isStale,
  language,
  problem,
  revealed,
  run,
  showsSolution,
  status,
}: {
  changed: "code" | "input";
  expectedOutput: string | null;
  isForOwnInput: boolean;
  isRunning: boolean;
  isStale: boolean;
  language: ProgramLanguage;
  problem: RunProblem | null;
  revealed: boolean;
  run: ProgramRun | null;
  showsSolution: boolean;
  status: string | null;
}) {
  const expected = expectedOutput === null ? null : displayedOutput(expectedOutput);
  const failed = run !== null && run.stop !== "done";
  const isNeutral = isStale || isForOwnInput || revealed || showsSolution || failed;

  return (
    <div className="@container flex flex-col gap-3">
      <OutputComparison
        expected={expected}
        output={outputShown({ revealed, run, showsSolution })}
        isNeutral={isNeutral}
        isStale={isStale}
        run={run}
        showsDifference={!isNeutral && !isRunning}
        status={status}
      />

      <div className={cn("contents", showsSolution && "invisible")}>
        {run && !isRunning && !revealed && (
          <RunNote changed={changed} isForOwnInput={isForOwnInput} isStale={isStale} />
        )}

        {problem && (
          <RunFailure role="alert" tone={problem.tone}>
            {problem.text}
          </RunFailure>
        )}

        {run && !isStale && !problem && <StopNotice language={language} run={run} />}

        {run && !isStale && <ErrorOutput run={run} />}
      </div>
    </div>
  );
}
