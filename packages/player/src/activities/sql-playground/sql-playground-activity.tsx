"use client";

import {
  MAX_PROGRAM_OUTPUT_LENGTH,
  PROGRAM_TIME_LIMIT_MS,
} from "@zoonk/core/library/activities/programs/program-limits";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import {
  ActivityCanvas,
  ActivityCanvasLabel,
  ActivityTextAlternative,
} from "../_components/activity-canvas";
import { ActivityCodeEditor } from "../_components/activity-code";
import { ActivitySnippetBar, useInsertSnippet } from "../_components/activity-snippet-bar";
import { RunFailure, RunText } from "../_sandbox/run-failure";
import { type QueryRun, runQuery } from "../_sandbox/run-query";
import { SandboxRunBar, useRunProblem, useRunStatus } from "../_sandbox/sandbox-run-bar";
import { useEditorRun } from "../_sandbox/use-editor-run";
import { useSandboxRuntime } from "../_sandbox/use-sandbox-runtime";
import { expectedInteraction } from "../_utils/activity-expected";
import { type ActivityRendererProps } from "../activity-renderer";
import { SqlResult } from "./sql-result";
import { sqlSnippets } from "./sql-snippets";
import { SqlTableViewer } from "./sql-table";

type SqlPlaygroundProps = ActivityRendererProps<"sqlPlayground">;

type QueryState = QueryRun | null;

const RUNTIME_NAME = "SQLite";

function stateFromAnswer(answer: SqlPlaygroundProps["answer"]): QueryState {
  return answer?.kind === "rows"
    ? { result: { columns: answer.columns, rows: answer.rows }, status: "done" }
    : null;
}

/** The engine's own error in the code's font; SQLite not loading is ours, not the query's. */
function QueryFailure({ run }: { run: Exclude<QueryRun, { status: "done" }> }) {
  const t = useExtracted();

  if (run.status === "unavailable") {
    return (
      <RunFailure role="status" tone="neutral">
        {t("SQLite didn't load. Check your connection and try again.")}
      </RunFailure>
    );
  }

  return (
    <RunFailure role="status" tone="error">
      {run.status === "error" && <RunText>{run.message}</RunText>}
      {run.status === "tooManyRows" &&
        t("The query returned too many rows. Is a join missing its condition?")}
      {run.status === "tooWide" && t("Select fewer columns or give them shorter names.")}
      {run.status === "timeout" &&
        t("The query took more than {seconds} seconds and was stopped.", {
          seconds: String(PROGRAM_TIME_LIMIT_MS.sql / MS_PER_SECOND),
        })}
    </RunFailure>
  );
}

export function SqlPlaygroundActivity({
  answer,
  content,
  expected,
  labelId,
  onAnswerChange,
  phase,
}: SqlPlaygroundProps) {
  const t = useExtracted();
  const editorId = useId();
  const { fields } = content;
  const isChecked = phase === "checked";
  const opensToAnswer = useFirstValue(!isChecked);
  const savedQuery = answer?.kind === "rows" ? answer.query : null;
  const runtime = useSandboxRuntime("sql");
  const [query, setQuery] = useState(phase === "explore" ? fields.solution : (savedQuery ?? ""));
  const [state, setState] = useState<QueryState>(() => stateFromAnswer(answer));
  const editorRun = useEditorRun({ isChecked, onAnswerChange });
  const { isRunning, isStale } = editorRun;
  const expectedRows = expectedInteraction(expected, "rows");
  const result = state?.status === "done" ? state.result : null;

  const snippets = sqlSnippets(fields.tables);

  const problem = useRunProblem({
    problem: null,
    runtimeName: RUNTIME_NAME,
    runtimeStatus: runtime.status,
  });

  const status = useRunStatus({ isRunning, runtimeStatus: runtime.status });

  const failure = state && state.status !== "done" && !isStale ? state : null;

  function change(next: string) {
    setQuery(next);
    editorRun.edit(next);
  }

  const { fieldRef, insert } = useInsertSnippet({ onChange: change, value: query });

  async function handleRun() {
    if (isChecked || isRunning || !query.trim()) {
      return;
    }

    const started = editorRun.start();

    if (started === null) {
      return;
    }

    const run = await runQuery({ query, tables: fields.tables });

    if (!editorRun.finish(started)) {
      return;
    }

    if (run.status === "done") {
      setState(run);

      editorRun.show(query, {
        ...run.result,
        kind: "rows",
        ...(query.length <= MAX_PROGRAM_OUTPUT_LENGTH && { query }),
      });

      return;
    }

    setState(run);
    editorRun.show(query, null);
  }

  return (
    <ActivityCanvas className="gap-3" labelId={labelId}>
      <div className="flex flex-col gap-2">
        {fields.tables.map((table) => (
          <SqlTableViewer key={table.name} table={table} />
        ))}
      </div>

      {(opensToAnswer || query) && (
        <div className="flex flex-col gap-2">
          <label className="text-muted-foreground text-xs font-medium" htmlFor={editorId}>
            {t("Query")}
          </label>

          <ActivityCodeEditor
            editorRef={fieldRef}
            id={editorId}
            label={t("Query")}
            language="sql"
            onChange={change}
            onSubmit={() => void handleRun()}
            placeholder="SELECT"
            readOnly={isChecked}
            value={query}
          />

          <ActivitySnippetBar
            disabled={isChecked}
            label={t("SQL words, tables and columns")}
            onInsert={insert}
            snippets={snippets}
          />

          <SandboxRunBar
            canRun={query.trim() !== ""}
            isLocked={isChecked}
            hasRun={state !== null}
            isRunning={isRunning}
            isExploring={phase === "explore"}
            onRetry={runtime.retry}
            onRun={() => void handleRun()}
            runtimeStatus={runtime.status}
          />
        </div>
      )}

      <ActivityCanvasLabel className="font-medium empty:hidden" role="status">
        {!result && status}
      </ActivityCanvasLabel>

      {problem && (
        <RunFailure role="alert" tone={problem.tone}>
          {problem.text}
        </RunFailure>
      )}

      {failure && !status && !problem && <QueryFailure run={failure} />}

      {result && (
        <SqlResult
          expected={isChecked ? expectedRows : null}
          isStale={isStale}
          result={result}
          status={status}
        />
      )}

      <ActivityTextAlternative>
        {t("Tables to query: {tables}. Write a SQL query, run it, and read the result.", {
          tables: fields.tables
            .map(
              (table) => `${table.name} (${table.columns.map((column) => column.name).join(", ")})`,
            )
            .join("; "),
        })}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}
