"use client";

import {
  type ProgramLanguage,
  isSandboxLanguage,
} from "@zoonk/core/library/activities/programs/program-languages";
import { PROGRAM_TIME_LIMIT_MS } from "@zoonk/core/library/activities/programs/program-limits";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { SidewaysScroll } from "@zoonk/ui/components/sideways-scroll";
import { cn } from "@zoonk/ui/lib/utils";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { CircleX } from "lucide-react";
import { useExtracted } from "next-intl";
import { NotQuiteLead } from "../../components/not-quite-lead";
import { ACTIVITY_BOX_CLASS } from "../_components/activity-canvas";
import { RunFailure, RunText } from "../_sandbox/run-failure";
import { type ProgramRun } from "../_sandbox/run-program";
import { type RunProblem } from "../_sandbox/sandbox-run-bar";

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
        <div className={cn("min-w-0 [grid-area:1/1]", status && "invisible")}>
          <SidewaysScroll label={label}>{children}</SidewaysScroll>
        </div>

        {status && <p className="text-muted-foreground py-1 text-sm [grid-area:1/1]">{status}</p>}
      </div>
    </div>
  );
}

function OutputText({ className, text }: { className?: string; text: string }) {
  return (
    <pre className={cn("min-w-max font-mono text-lg font-semibold whitespace-pre", className)}>
      {text}
    </pre>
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
  hasTarget,
  matches,
  run,
}: {
  hasTarget: boolean;
  matches: boolean;
  run: ProgramRun | null;
}) {
  const t = useExtracted();

  if (run === null) {
    return <p className="text-muted-foreground py-1 text-sm">{t("Run the code to see it")}</p>;
  }

  if (run.output === "") {
    return <p className="text-muted-foreground py-1 text-sm">{t("Nothing printed")}</p>;
  }

  return (
    <OutputText
      className={cn(hasTarget && (matches ? "text-success-text" : "text-destructive-text"))}
      text={run.output.trimEnd()}
    />
  );
}

/** What the program printed to its errors when no line says it, and the likely mistake behind it. */
function ProgramNotes({ mistake, run }: { mistake: string | null; run: ProgramRun }) {
  const t = useExtracted();

  return (
    <>
      {run.errorOutput && (run.error?.line ?? null) === null && (
        <SidewaysScroll label={t("Error")}>
          <pre className="text-muted-foreground min-w-max font-mono text-xs whitespace-pre">
            {run.errorOutput}
          </pre>
        </SidewaysScroll>
      )}

      {mistake && (
        <p className="flex gap-2.5 text-sm leading-relaxed">
          <CircleX aria-hidden="true" className="text-destructive-text mt-0.5 size-4 shrink-0" />
          <span>
            <NotQuiteLead /> <LessonRichText text={mistake} />
          </span>
        </p>
      )}
    </>
  );
}

export function CodeRunnerOutput({
  expectedOutput,
  isRunning,
  isStale,
  language,
  matches,
  mistake,
  problem,
  run,
  status,
}: {
  expectedOutput: string | null;
  isRunning: boolean;
  isStale: boolean;
  language: ProgramLanguage;
  matches: boolean;
  mistake: string | null;
  problem: RunProblem | null;
  run: ProgramRun | null;
  status: string | null;
}) {
  const t = useExtracted();

  return (
    <div className="@container flex flex-col gap-3">
      {/* Side by side while each half has room for its words, at any text size; stacked when not. */}
      <div
        className={cn(
          ACTIVITY_BOX_CLASS,
          "grid grid-cols-1 overflow-hidden",
          expectedOutput !== null && "@3xs:grid-cols-2",
        )}
      >
        <OutputCell
          className={cn(isStale && run && "opacity-60")}
          label={t("Output")}
          status={status}
        >
          <PrintedOutput
            hasTarget={expectedOutput !== null && !isStale}
            matches={matches}
            run={run}
          />
        </OutputCell>

        {expectedOutput !== null && (
          <OutputCell className="border-t @3xs:border-t-0 @3xs:border-l" label={t("Expected")}>
            <OutputText text={expectedOutput.trimEnd()} />
          </OutputCell>
        )}
      </div>

      {/* A run answers the note, which comes back only if the code changes again after it. */}
      {isStale && run && !isRunning && (
        <p className="text-muted-foreground text-xs">
          {t("You changed the code. Run it again to see the new output.")}
        </p>
      )}

      {problem && (
        <RunFailure role="alert" tone={problem.tone}>
          {problem.text}
        </RunFailure>
      )}

      {run && !isStale && !problem && <StopNotice language={language} run={run} />}

      {run && !isStale && <ProgramNotes mistake={mistake} run={run} />}
    </div>
  );
}
