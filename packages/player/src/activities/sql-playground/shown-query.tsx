"use client";

import { useExtracted } from "next-intl";
import { useState } from "react";
import { ActivityCanvas } from "../_components/activity-canvas";
import { ActivityCodeEditor } from "../_components/activity-code";
import { ShownResult } from "../_components/shown-result";
import { type QueryRun, runQuery } from "../_sandbox/run-query";
import { SandboxRunAction } from "../_sandbox/sandbox-run-bar";
import { useSandboxRuntime } from "../_sandbox/use-sandbox-runtime";
import { type ActivityRendererProps } from "../activity-renderer";
import { SqlResult } from "./sql-result";
import { SqlTableViewer } from "./sql-table";

/** A finished query that runs in front of the learner, on the tables it asks. */
export function ShownQuery({
  content: { fields },
  labelId,
  shown,
}: ActivityRendererProps<"sqlPlayground">) {
  const t = useExtracted();
  const runtime = useSandboxRuntime("sql");
  const [isRunning, setIsRunning] = useState(false);

  const [run, setRun] = useState<QueryRun | null>(() =>
    shown?.isDone ? { result: fields.expected, status: "done" } : null,
  );

  async function handleRun() {
    setIsRunning(true);
    setRun(await runQuery({ query: fields.solution, tables: fields.tables }));
    setIsRunning(false);
  }

  const result = run?.status === "done" && !isRunning ? run.result : null;

  return (
    <ActivityCanvas className="gap-3" labelId={labelId}>
      {fields.tables.map((table) => (
        <SqlTableViewer key={table.name} table={table} />
      ))}

      <ActivityCodeEditor
        aria-label={t("Query")}
        label={t("Query")}
        language="sql"
        onChange={() => null}
        readOnly
        value={fields.solution}
      />

      {result && <SqlResult expected={null} result={result} />}

      {result ? (
        <ShownResult onReplay={() => void handleRun()} shown={shown} />
      ) : (
        <SandboxRunAction
          canRun
          isRunning={isRunning}
          onRetry={runtime.retry}
          onRun={() => void handleRun()}
          runtimeStatus={runtime.status}
        />
      )}
    </ActivityCanvas>
  );
}
