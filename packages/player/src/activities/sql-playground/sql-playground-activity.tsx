"use client";

import { checkActivityAnswer } from "@zoonk/core/library/activities/activity-answers";
import { PROGRAM_TIME_LIMIT_MS } from "@zoonk/core/library/activities/programs/program-limits";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { ActivityCodeEditor } from "../_components/activity-code";
import { ActivitySnippetBar, useInsertSnippet } from "../_components/activity-snippet-bar";
import { type QueryResult, type QueryRun, runQuery } from "../_sandbox/run-query";
import { SandboxRunBar } from "../_sandbox/sandbox-run-bar";
import { useEditorRun } from "../_sandbox/use-editor-run";
import { useSandboxRuntime } from "../_sandbox/use-sandbox-runtime";
import { expectedInteraction } from "../_utils/activity-expected";
import { type ActivityRendererProps } from "../activity-renderer";
import { SqlResult } from "./sql-result";
import { SqlReview } from "./sql-review";
import { sqlSnippets } from "./sql-snippets";
import { SqlTableViewer } from "./sql-table";

type SqlPlaygroundProps = ActivityRendererProps<"sqlPlayground">;

type QueryState =
  | { message: string; status: "error" }
  | { result: QueryResult; status: "done" }
  | null;

const RUNTIME_NAME = "SQLite";

function stateFromAnswer(answer: SqlPlaygroundProps["answer"]): QueryState {
  return answer?.kind === "rows"
    ? { result: { columns: answer.columns, rows: answer.rows }, status: "done" }
    : null;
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
  const runtime = useSandboxRuntime("sql");
  const [query, setQuery] = useState(phase === "explore" ? fields.solution : "");
  const [state, setState] = useState<QueryState>(() => stateFromAnswer(answer));
  const editorRun = useEditorRun({ isChecked });
  const { isRunning, isStale } = editorRun;
  const expectedRows = expectedInteraction(expected, "rows");
  const result = state?.status === "done" ? state.result : null;

  const snippets = sqlSnippets(fields.tables);

  function change(next: string) {
    setQuery(next);

    editorRun.edit();
    onAnswerChange(null);
  }

  const { fieldRef, insert } = useInsertSnippet({ onChange: change, value: query });

  function runErrorMessage(run: Exclude<QueryRun, { status: "done" }>): string {
    if (run.status === "error") {
      return run.message;
    }

    if (run.status === "tooManyRows") {
      return t("The query returned too many rows. Is a join missing its condition?");
    }

    return run.status === "timeout"
      ? t("The query took more than {seconds} seconds and was stopped.", {
          seconds: String(PROGRAM_TIME_LIMIT_MS.sql / MS_PER_SECOND),
        })
      : t("SQLite didn't load. Check your connection and try again.");
  }

  async function handleRun() {
    if (isChecked || isRunning || !query.trim()) {
      return;
    }

    const revision = editorRun.start();

    if (revision === null) {
      return;
    }

    const run = await runQuery({ query, tables: fields.tables });
    const status = editorRun.finish(revision);

    if (status === "cancelled") {
      return;
    }

    if (run.status === "done") {
      setState(run);

      onAnswerChange(
        status === "current"
          ? { columns: run.result.columns, kind: "rows", rows: run.result.rows }
          : null,
      );

      return;
    }

    setState({ message: runErrorMessage(run), status: "error" });
    onAnswerChange(null);
  }

  const isCorrect =
    result !== null &&
    checkActivityAnswer(content, { columns: result.columns, kind: "rows", rows: result.rows });

  return (
    <ActivityCanvas className="gap-3" labelId={labelId}>
      <div className="flex flex-col gap-2">
        {fields.tables.map((table) => (
          <SqlTableViewer key={table.name} table={table} />
        ))}
      </div>

      {(!isChecked || query) && (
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
            canRun={!isChecked && query.trim() !== ""}
            hasRun={state !== null}
            isRunning={isRunning}
            isExploring={phase === "explore"}
            onRetry={runtime.retry}
            onRun={() => void handleRun()}
            runtimeName={RUNTIME_NAME}
            runtimeStatus={runtime.status}
          />
        </div>
      )}

      {state?.status === "error" && !isStale && (
        <p className="text-destructive-text font-mono text-sm" role="status">
          {state.message}
        </p>
      )}

      {result && (
        <SqlResult expected={isChecked ? expectedRows : null} isStale={isStale} result={result} />
      )}

      {isChecked && expectedRows && (
        <SqlReview
          content={content}
          expected={expectedRows}
          isCorrect={isCorrect}
          result={result}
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
