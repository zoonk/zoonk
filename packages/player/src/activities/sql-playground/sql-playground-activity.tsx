"use client";

import { checkActivityAnswer } from "@zoonk/core/library/activities/activity-answers";
import {
  MAX_PROGRAM_OUTPUT_LENGTH,
  PROGRAM_TIME_LIMIT_MS,
} from "@zoonk/core/library/activities/programs/program-limits";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { z } from "zod";
import {
  ActivityCanvas,
  ActivityCanvasLabel,
  ActivityTextAlternative,
} from "../_components/activity-canvas";
import { ActivityCodeEditor } from "../_components/activity-code";
import { ActivitySnippetBar, useInsertSnippet } from "../_components/activity-snippet-bar";
import { RunFailure, RunText } from "../_sandbox/run-failure";
import { type QueryRun, runQuery } from "../_sandbox/run-query";
import { useSandboxHints } from "../_sandbox/sandbox-hints";
import { SandboxRunBar, useRunProblem, useRunStatus } from "../_sandbox/sandbox-run-bar";
import { useEditorRun } from "../_sandbox/use-editor-run";
import { useSandboxRuntime } from "../_sandbox/use-sandbox-runtime";
import { expectedInteraction } from "../_utils/activity-expected";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { ExpectedSqlResult, SqlResult } from "./sql-result";
import { sqlSnippets } from "./sql-snippets";
import { SqlTableViewer } from "./sql-table";

const querySchema = z.string();

type SqlPlaygroundProps = ActivityRendererProps<"sqlPlayground">;

type QueryState = QueryRun | null;

const RUNTIME_NAME = "SQLite";

function initialQuery({ answer, content, phase }: SqlPlaygroundProps) {
  if (phase === "explore") {
    return content.fields.solution;
  }

  return answer?.kind === "rows" ? (answer.query ?? "") : "";
}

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
        {t("SQLite didn’t load. Check your connection and try again.")}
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

function queryWork(run: QueryState, isStale: boolean) {
  if (!run || isStale) {
    return null;
  }

  if (run.status === "done") {
    return { ...run.result, error: null };
  }

  return { columns: [], error: run.status === "error" ? run.message : run.status, rows: [] };
}

function QueryOutput({
  expected,
  isChecked,
  isRunning,
  isStale,
  runtime,
  showsSolution,
  state,
}: {
  expected: SqlPlaygroundProps["expected"];
  isChecked: boolean;
  isRunning: boolean;
  isStale: boolean;
  runtime: ReturnType<typeof useSandboxRuntime>;
  showsSolution: boolean;
  state: QueryState;
}) {
  const expectedRows = expectedInteraction(expected, "rows");
  const result = state?.status === "done" ? state.result : null;

  const problem = useRunProblem({
    problem: null,
    runtimeName: RUNTIME_NAME,
    runtimeStatus: runtime.status,
  });

  const status = useRunStatus({ isRunning, runtimeStatus: runtime.status });

  if (showsSolution) {
    return result && expectedRows ? <ExpectedSqlResult expected={expectedRows} /> : null;
  }

  const failure = state && state.status !== "done" && !isStale ? state : null;

  return (
    <>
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
    </>
  );
}

export function SqlPlaygroundActivity(props: SqlPlaygroundProps) {
  if (props.preview) {
    return props.content.fields.tables.map((table) => (
      <SqlTableViewer key={table.name} table={table} />
    ));
  }

  return <Exercise {...props} />;
}

function Exercise(props: SqlPlaygroundProps) {
  const { answer, content, expected, labelId, onAnswerChange, phase } = props;
  const t = useExtracted();
  const editorId = useId();
  const { fields } = content;
  const isChecked = phase === "checked";
  const opensToAnswer = useFirstValue(!isChecked);
  const runtime = useSandboxRuntime("sql");
  const [query, setQuery] = usePracticeState("query", querySchema, () => initialQuery(props));
  const [state, setState] = useState<QueryState>(() => stateFromAnswer(answer));
  const editorRun = useEditorRun({ isChecked, onAnswerChange });
  const { isRunning, isStale } = editorRun;
  const snippets = sqlSnippets(fields.tables);
  const [toggled, setToggled] = useState(false);
  const revealed = answer?.kind === "revealed";
  const canCompare = isChecked && answer && !checkActivityAnswer(content, answer);
  const showsSolution = isChecked && revealed !== toggled;

  const hints = useSandboxHints({
    answer,
    isRunning,
    onAnswerChange,
    phase,
    template: "sqlPlayground",
    work: () => ({ kind: "sql", query, run: queryWork(state, isStale) }),
  });

  function change(next: string) {
    hints.change("edit");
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

    hints.change("run");
    const run = await runQuery({ query, tables: fields.tables });

    if (!editorRun.finish(started)) {
      return;
    }

    if (
      !content.practice ||
      run.status !== "done" ||
      !checkActivityAnswer(content, { ...run.result, kind: "rows" })
    ) {
      hints.finish({ error: run.status !== "done", matches: [] });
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
    <ActivityCanvas className="gap-2" labelId={labelId}>
      <div className="flex flex-col gap-2">
        {fields.tables.map((table) => (
          <SqlTableViewer key={table.name} table={table} />
        ))}
      </div>

      {(opensToAnswer || query || revealed) && (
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
            value={showsSolution ? fields.solution : query}
          />

          <ActivitySnippetBar
            disabled={isChecked}
            label={t("SQL words, tables and columns")}
            onInsert={insert}
            snippets={snippets}
          />

          <SandboxRunBar
            hint={hints.button}
            solution={
              hints.button || revealed
                ? {
                    available: Boolean(canCompare),
                    onToggle: () => setToggled(!toggled),
                    showsSolution,
                  }
                : undefined
            }
            onReset={
              query || state
                ? () => {
                    hints.change("edit");
                    setQuery("");
                    setState(null);
                    editorRun.reset();
                  }
                : undefined
            }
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

      {hints.note}
      <QueryOutput
        showsSolution={showsSolution}
        expected={expected}
        isChecked={isChecked && !revealed}
        isRunning={isRunning}
        isStale={isStale}
        runtime={runtime}
        state={state}
      />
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
