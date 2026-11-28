"use client";

import {
  type ProgramLanguage,
  isSandboxLanguage,
} from "@zoonk/core/library/activities/program-languages";
import { PROGRAM_TIME_LIMIT_MS } from "@zoonk/core/library/activities/program-limits";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson";
import { SidewaysScroll } from "@zoonk/ui/components/sideways-scroll";
import { cn } from "@zoonk/ui/lib/utils";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { CircleX } from "lucide-react";
import { useExtracted } from "next-intl";
import { NotQuiteLead } from "../../components/not-quite-lead";
import { ACTIVITY_BOX_CLASS } from "../_components/activity-canvas";
import { type ProgramRun } from "../_sandbox/run-program";

function OutputCell({
  children,
  className,
  label,
}: {
  children: React.ReactNode;
  className?: string;
  label: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5 px-3 py-3", className)}>
      <p className="text-muted-foreground text-xs font-medium">{label}</p>
      <SidewaysScroll label={label}>{children}</SidewaysScroll>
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
      return run.error.line === null
        ? run.error.message
        : t("Line {line}: {error}", { error: run.error.message, line: String(run.error.line) });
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
    <p className="text-destructive-text flex gap-2 font-mono text-sm leading-snug" role="status">
      <CircleX aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span className="min-w-0 wrap-break-word">{message}</span>
    </p>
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

export function CodeRunnerOutput({
  expectedOutput,
  isStale,
  language,
  matches,
  mistake,
  run,
}: {
  expectedOutput: string | null;
  isStale: boolean;
  language: ProgramLanguage;
  matches: boolean;
  mistake: string | null;
  run: ProgramRun | null;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-3">
      <div
        className={cn(
          ACTIVITY_BOX_CLASS,
          "grid overflow-hidden",
          expectedOutput !== null && "grid-cols-2",
        )}
      >
        <OutputCell className={cn(isStale && run && "opacity-60")} label={t("Output")}>
          <PrintedOutput
            hasTarget={expectedOutput !== null && !isStale}
            matches={matches}
            run={run}
          />
        </OutputCell>

        {expectedOutput !== null && (
          <OutputCell className="border-l" label={t("Expected")}>
            <OutputText text={expectedOutput.trimEnd()} />
          </OutputCell>
        )}
      </div>

      {isStale && run && (
        <p className="text-muted-foreground text-xs">
          {t("You changed the code. Run it again to see the new output.")}
        </p>
      )}

      {run && !isStale && <StopNotice language={language} run={run} />}

      {run?.errorOutput && (run.error?.line ?? null) === null && !isStale && (
        <SidewaysScroll label={t("Error")}>
          <pre className="text-muted-foreground min-w-max font-mono text-xs whitespace-pre">
            {run.errorOutput}
          </pre>
        </SidewaysScroll>
      )}

      {mistake && !isStale && (
        <p className="flex gap-2.5 text-sm leading-relaxed">
          <CircleX aria-hidden="true" className="text-destructive-text mt-0.5 size-4 shrink-0" />
          <span>
            <NotQuiteLead /> <LessonRichText text={mistake} />
          </span>
        </p>
      )}
    </div>
  );
}
