import { CODE_FOCUS_CLASS } from "@zoonk/learn/code/code-listing";
import { ProgramOutput } from "@zoonk/learn/code/program-output";
import { cn } from "@zoonk/ui/lib/utils";
import { Check, X } from "lucide-react";
import { useExtracted } from "next-intl";
import { ACTIVITY_BOX_CLASS } from "../_components/activity-canvas";
import { type ProgramRun } from "../_sandbox/run-program";
import { displayedOutput, outputRows } from "./code-runner-program";

function ComparisonRow({
  row,
  focused,
  showsSolution,
}: {
  showsSolution: boolean;
  focused: boolean;
  row: ReturnType<typeof outputRows>[number];
}) {
  const t = useExtracted();
  const { difference, expected, matches, output } = row;

  return (
    <li
      className={cn(
        "grid grid-cols-[1fr_auto] items-start gap-x-2 py-1.5",
        focused && [CODE_FOCUS_CLASS, "-mx-1.5 px-1.5"],
      )}
    >
      <ProgramOutput
        className={cn(
          "min-h-6",
          expected === undefined && (showsSolution ? "invisible" : "text-muted-foreground"),
        )}
        difference={showsSolution ? null : difference?.expected}
        text={expected ?? "—"}
      />
      {matches && !showsSolution && (
        <Check aria-label={t("Matches")} role="img" className="text-success-text mt-1 size-4" />
      )}
      {difference && (
        <div className={cn("contents", showsSolution && "invisible")}>
          <span className="sr-only">{t("Output")}</span>
          <ProgramOutput
            className={cn(
              "col-start-1 min-h-6",
              output === undefined ? "text-muted-foreground" : "text-destructive-text",
            )}
            difference={difference.output}
            text={output ?? "—"}
          />
          <X
            aria-label={t("Doesn’t match")}
            role="img"
            className="text-destructive-text mt-1 size-4"
          />
        </div>
      )}
    </li>
  );
}

export function OutputComparison({
  expected,
  focusedRow,
  showsSolution,
  isForOwnInput,
  isStale,
  run,
  status,
}: {
  expected: string | null;
  focusedRow?: number;
  showsSolution: boolean;
  isForOwnInput: boolean;
  isStale: boolean;
  run: ProgramRun | null;
  status: string | null;
}) {
  const t = useExtracted();
  const compare = expected !== null && !isForOwnInput && run?.stop === "done";
  const rows = outputRows({ expected: expected ?? "", output: compare ? run.output : null });
  const empty = !run?.output.trim();
  const hidden = showsSolution ? "invisible" : undefined;

  return (
    <div className={cn(ACTIVITY_BOX_CLASS, "overflow-hidden")}>
      <p className="text-muted-foreground border-b px-3 py-2 text-xs font-medium">
        {expected === null ? t("Output") : t("Expected")}
      </p>
      <div aria-live="polite" className="grid grid-cols-1 px-3">
        <div
          className={cn("min-w-0 [grid-area:1/1]", status && "invisible", isStale && "opacity-60")}
        >
          {expected !== null && (
            <ol className="divide-y">
              {rows.map((row) => (
                <ComparisonRow
                  showsSolution={showsSolution}
                  focused={focusedRow === row.number}
                  key={row.number}
                  row={row}
                />
              ))}
            </ol>
          )}
          {empty && (
            <p className={cn("text-muted-foreground py-1.5 text-sm leading-6", hidden)}>
              {run ? t("Nothing printed") : t("Run the code to see it")}
            </p>
          )}
          {run && !empty && !compare && (
            <div className={cn("py-1.5 not-first:border-t", hidden)}>
              {expected !== null && (
                <p className="text-muted-foreground text-xs font-medium">{t("Output")}</p>
              )}
              <ProgramOutput text={displayedOutput(run.output)} />
            </div>
          )}
        </div>
        {status && (
          <p className="text-muted-foreground py-1.5 text-sm leading-6 [grid-area:1/1]">{status}</p>
        )}
      </div>
    </div>
  );
}
