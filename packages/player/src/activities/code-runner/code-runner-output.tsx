"use client";

import { type ActivityHint } from "@zoonk/core/library/activities/hints/activity-hint-contract";
import {
  type ProgramLanguage,
  isSandboxLanguage,
} from "@zoonk/core/library/activities/programs/program-languages";
import { PROGRAM_TIME_LIMIT_MS } from "@zoonk/core/library/activities/programs/program-limits";
import { SidewaysScroll } from "@zoonk/ui/components/sideways-scroll";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { useExtracted } from "next-intl";
import { RunFailure, RunText } from "../_sandbox/run-failure";
import { type ProgramRun } from "../_sandbox/run-program";
import { type RunProblem } from "../_sandbox/sandbox-run-bar";
import { hasPythonSyntaxHint } from "./code-runner-program";
import { OutputComparison } from "./output-comparison";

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

/**
 * `changed` is what the learner changed since the last run. A run on their own input
 * (`isForOwnInput`) is shown as it is, never against the expected output.
 */
export function CodeRunnerOutput({
  changed,
  expectedOutput,
  isForOwnInput,
  isRunning,
  isStale,
  language,
  focus,
  revealed,
  showsSolution,
  problem,
  run,
  status,
}: {
  changed: "code" | "input";
  expectedOutput: string | null;
  isForOwnInput: boolean;
  isRunning: boolean;
  isStale: boolean;
  language: ProgramLanguage;
  focus: ActivityHint["focus"];
  revealed: boolean;
  showsSolution: boolean;
  problem: RunProblem | null;
  run: ProgramRun | null;
  status: string | null;
}) {
  return (
    <div className="@container flex flex-col gap-3">
      <OutputComparison
        focusedRow={focus?.kind === "outputRow" ? focus.index : undefined}
        revealed={revealed}
        showsSolution={showsSolution}
        expected={expectedOutput}
        isForOwnInput={isForOwnInput}
        isStale={isStale && run !== null}
        run={run}
        status={status}
      />

      <div className={showsSolution ? "invisible contents" : "contents"}>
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
