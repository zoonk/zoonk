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
}: {
  focused: boolean;
  row: ReturnType<typeof outputRows>[number];
}) {
  const t = useExtracted();
  const { difference, expected, matches, output } = row;

  return (
    <li
      className={cn(
        "grid grid-cols-[1fr_auto] items-start gap-x-2 py-0.5",
        focused && [CODE_FOCUS_CLASS, "-mx-1.5 px-1.5"],
      )}
    >
      <ProgramOutput
        className={cn("min-h-5 leading-5", expected === undefined && "text-muted-foreground")}
        difference={difference?.expected}
        text={expected ?? "—"}
      />
      {matches && (
        <Check aria-label={t("Matches")} role="img" className="text-success-text mt-0.5 size-4" />
      )}
      {difference && (
        <>
          <span className="sr-only">{t("Output")}</span>
          <ProgramOutput
            className={cn(
              "col-start-1 min-h-5 leading-5",
              output === undefined ? "text-muted-foreground" : "text-destructive-text",
            )}
            difference={difference.output}
            text={output ?? "—"}
          />
          <X
            aria-label={t("Doesn’t match")}
            role="img"
            className="text-destructive-text mt-0.5 size-4"
          />
        </>
      )}
    </li>
  );
}

function ComparisonRows({
  expected,
  output,
  focusedRow,
}: {
  expected: string;
  output: string | null;
  focusedRow?: number;
}) {
  return (
    <ol className="min-w-0 divide-y [grid-area:1/1]">
      {outputRows({ expected, output }).map((row) => (
        <ComparisonRow focused={focusedRow === row.number} key={row.number} row={row} />
      ))}
    </ol>
  );
}

function EmptyOutput({ run, revealed }: { run: ProgramRun | null; revealed: boolean }) {
  const t = useExtracted();

  return (
    <p
      className={cn(
        "text-muted-foreground py-1.5 text-sm leading-6",
        !run && revealed && "invisible",
      )}
    >
      {run ? t("Nothing printed") : t("Run the code to see it")}
    </p>
  );
}

export function OutputComparison({
  expected,
  focusedRow,
  revealed,
  showsSolution,
  isForOwnInput,
  isStale,
  run,
  status,
}: {
  expected: string | null;
  focusedRow?: number;
  revealed: boolean;
  showsSolution: boolean;
  isForOwnInput: boolean;
  isStale: boolean;
  run: ProgramRun | null;
  status: string | null;
}) {
  const t = useExtracted();
  const compare = expected !== null && !isForOwnInput && !isStale && run?.stop === "done";
  const empty = !run?.output.trim();

  return (
    <div className={cn(ACTIVITY_BOX_CLASS, "overflow-hidden")}>
      <p className="text-muted-foreground border-b px-3 py-1.5 text-xs font-medium">
        {expected === null ? t("Output") : t("Expected")}
      </p>
      <div aria-live="polite" className="grid grid-cols-1 px-3">
        <div
          className={cn(
            "min-w-0 [grid-area:1/1]",
            (status || showsSolution) && "invisible",
            isStale && "opacity-60",
          )}
        >
          {expected !== null && (
            <ComparisonRows
              expected={expected}
              focusedRow={focusedRow}
              output={compare ? run.output : null}
            />
          )}
          {empty && <EmptyOutput run={run} revealed={revealed} />}
          {run && !empty && !compare && (
            <div className="py-1.5 not-first:border-t">
              {expected !== null && (
                <p className="text-muted-foreground text-xs font-medium">{t("Output")}</p>
              )}
              <ProgramOutput text={displayedOutput(run.output)} />
            </div>
          )}
        </div>
        {showsSolution && expected !== null && <ComparisonRows expected={expected} output={null} />}
        {status && (
          <p className="text-muted-foreground py-1.5 text-sm leading-6 [grid-area:1/1]">{status}</p>
        )}
      </div>
    </div>
  );
}
