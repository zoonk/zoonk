"use client";

import { checkActivityAnswer } from "@zoonk/core/library/activities/activity-answers";
import { getActivityExpected } from "@zoonk/core/library/activities/activity-expected";
import {
  MAX_PROGRAM_OUTPUT_LENGTH,
  PROGRAM_TIME_LIMIT_MS,
} from "@zoonk/core/library/activities/programs/program-limits";
import { playSound } from "@zoonk/ui/lib/sounds";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { z } from "zod";
import { TryResult } from "../../lesson/feedback/try-result";
import { useLessonPlayerConfig } from "../../lesson/lesson-player-context";
import { useCheckWhenAnswered } from "../../lesson/use-check-when-answered";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { ActivityCodeEditor } from "../_components/activity-code";
import { ActivitySnippetBar, useInsertSnippet } from "../_components/activity-snippet-bar";
import { RunFailure, RunText } from "../_sandbox/run-failure";
import { type QueryRun, runQuery } from "../_sandbox/run-query";
import { useSandboxHints } from "../_sandbox/sandbox-hints";
import {
  SandboxRunAction,
  SandboxRunButton,
  useRunProblem,
  useRunStatus,
} from "../_sandbox/sandbox-run-bar";
import { useEditorRun } from "../_sandbox/use-editor-run";
import { useSandboxRuntime } from "../_sandbox/use-sandbox-runtime";
import { expectedInteraction } from "../_utils/activity-expected";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { ShownQuery } from "./shown-query";
import { ExpectedSqlResult, SqlResult } from "./sql-result";
import { sqlSnippets } from "./sql-snippets";
import { SqlTableViewer } from "./sql-table";

const querySchema = z.string();

type SqlPlaygroundProps = ActivityRendererProps<"sqlPlayground">;

type QueryState = QueryRun | null;

const RUNTIME_NAME = "SQLite";

function stateFromAnswer(answer: SqlPlaygroundProps["answer"]): QueryState {
  return answer?.kind === "rows"
    ? { result: { columns: answer.columns, rows: answer.rows }, status: "done" }
    : null;
}

/** Why a query gave no table, in the engine's own words where they say more than ours. */
function useFailureText(run: QueryState): React.ReactNode {
  const t = useExtracted();

  if (run?.status === "error") {
    return <RunText>{run.message}</RunText>;
  }

  if (run?.status === "tooManyRows") {
    return t("The query returned too many rows. Is a join missing its condition?");
  }

  if (run?.status === "tooWide") {
    return t("Select fewer columns or give them shorter names.");
  }

  return run?.status === "timeout"
    ? t("The query took more than {seconds} seconds and was stopped.", {
        seconds: String(PROGRAM_TIME_LIMIT_MS.sql / MS_PER_SECOND),
      })
    : null;
}

function queryWork(run: QueryState) {
  if (!run) {
    return null;
  }

  if (run.status === "done") {
    return { ...run.result, error: null };
  }

  return { columns: [], error: run.status === "error" ? run.message : run.status, rows: [] };
}

function useQueryRun({ answer, content, onAnswerChange, phase }: SqlPlaygroundProps) {
  const { fields } = content;
  const { soundsEnabled } = useLessonPlayerConfig();
  const [state, setState] = useState<QueryState>(() => stateFromAnswer(answer));

  const editorRun = useEditorRun({ isChecked: phase === "checked", onAnswerChange });

  const check = useCheckWhenAnswered(answer);

  async function run(query: string, onMiss: (error: boolean) => void) {
    const started = editorRun.start();

    if (started === null) {
      return;
    }

    const result = await runQuery({ query, tables: fields.tables });

    if (!editorRun.finish(started)) {
      return;
    }

    setState(result);

    const rows =
      result.status === "done"
        ? {
            ...result.result,
            kind: "rows" as const,
            ...(query.length <= MAX_PROGRAM_OUTPUT_LENGTH && { query }),
          }
        : null;

    const isRight = rows !== null && checkActivityAnswer(content, rows);

    if (!editorRun.show(query, isRight && phase !== "explore" ? rows : null)) {
      return;
    }

    if (isRight) {
      check();
    } else if (result.status !== "unavailable" && phase !== "explore") {
      playSound("miss", { silent: !soundsEnabled });
      onMiss(result.status !== "done");
    }
  }

  const shown = editorRun.isStale || editorRun.isRunning ? null : state;

  return {
    edit: editorRun.edit,
    isRight:
      shown?.status === "done" && checkActivityAnswer(content, { ...shown.result, kind: "rows" }),
    isRunning: editorRun.isRunning,
    run,
    shown,
  };
}

/** What came back from the database, or what kept it from answering. */
function QueryOutcome({
  content,
  failure,
  isRunning,
  phase,
  revealed,
  runtime,
  shown,
}: Pick<SqlPlaygroundProps, "content" | "phase"> & {
  failure: React.ReactNode;
  isRunning: boolean;
  revealed: boolean;
  runtime: ReturnType<typeof useSandboxRuntime>;
  shown: QueryState;
}) {
  const problem = useRunProblem({
    problem: null,
    runtimeName: RUNTIME_NAME,
    runtimeStatus: runtime.status,
  });

  const status = useRunStatus({ isRunning, runtimeStatus: runtime.status });
  const expected = expectedInteraction(getActivityExpected(content), "rows");

  if (revealed) {
    return expected && <ExpectedSqlResult expected={expected} />;
  }

  return (
    <>
      {status && (
        <p className="text-muted-foreground text-sm" role="status">
          {status}
        </p>
      )}

      {shown?.status === "done" && (
        <SqlResult expected={phase === "answering" ? expected : null} result={shown.result} />
      )}

      {problem && (
        <RunFailure role="alert" tone={problem.tone}>
          {problem.text}
        </RunFailure>
      )}

      {failure && (
        <RunFailure role="status" tone="error">
          {failure}
        </RunFailure>
      )}
    </>
  );
}

/** Tables to ask, a query to write, and what the database answers. */
function WrittenQuery(props: SqlPlaygroundProps) {
  const { answer, content, labelId, onAnswerChange, phase } = props;
  const t = useExtracted();
  const { fields } = content;
  const isChecked = phase === "checked";
  const isExploring = phase === "explore";
  const revealed = answer?.kind === "revealed";
  const runtime = useSandboxRuntime("sql");
  const { edit, isRight, isRunning, run, shown } = useQueryRun(props);

  const [query, setQuery] = usePracticeState("query", querySchema, () => {
    if (isExploring) {
      return fields.solution;
    }

    return answer?.kind === "rows" ? (answer.query ?? "") : "";
  });

  const hints = useSandboxHints({
    answer,
    isRunning,
    onAnswerChange,
    phase,
    template: "sqlPlayground",
    work: () => ({ kind: "sql", query, run: queryWork(shown) }),
  });

  const failure = useFailureText(shown);

  const isMissed =
    phase === "answering" && shown !== null && shown.status !== "unavailable" && !isRight;

  function change(next: string) {
    hints.change("edit");
    setQuery(next);
    edit(next);
  }

  function handleRun() {
    if (isChecked || !query.trim()) {
      return;
    }

    hints.change("run");
    void run(query, (error) => hints.finish({ error, matches: [] }));
  }

  const { fieldRef, insert } = useInsertSnippet({ onChange: change, value: query });

  return (
    <>
      <ActivityCanvas className="gap-3" labelId={labelId}>
        {fields.tables.map((table) => (
          <SqlTableViewer key={table.name} table={table} />
        ))}

        {/* An answer saved before queries were kept has only its rows to show. */}
        <div className="flex flex-col gap-2" hidden={isChecked && !revealed && query === ""}>
          <ActivityCodeEditor
            aria-label={t("Query")}
            editorRef={fieldRef}
            label={t("Query")}
            language="sql"
            onChange={change}
            onSubmit={handleRun}
            placeholder="SELECT … FROM …"
            readOnly={isChecked}
            value={isChecked && revealed ? fields.solution : query}
          />

          <ActivitySnippetBar
            isDone={isChecked}
            label={t("SQL words, tables and columns")}
            onInsert={insert}
            snippets={sqlSnippets(fields)}
          />
        </div>

        {isExploring && (
          <SandboxRunButton
            hasRun={shown !== null}
            isRunning={isRunning}
            onRetry={runtime.retry}
            onRun={handleRun}
            runtimeStatus={runtime.status}
          />
        )}

        <QueryOutcome
          content={content}
          failure={isExploring ? failure : null}
          isRunning={isRunning}
          phase={phase}
          revealed={revealed}
          runtime={runtime}
          shown={shown}
        />

        {isMissed && <TryResult line={failure ?? content.practice?.hints.at(-1)?.text} />}

        {phase === "answering" && (
          <SandboxRunAction
            canRun={query.trim() !== ""}
            isRunning={isRunning}
            onRetry={runtime.retry}
            onRun={handleRun}
            runtimeStatus={runtime.status}
          />
        )}

        <ActivityTextAlternative>
          {t("Tables to query: {tables}. Write a SQL query, run it, and read the result.", {
            tables: fields.tables
              .map(
                (table) =>
                  `${table.name} (${table.columns.map((column) => column.name).join(", ")})`,
              )
              .join("; "),
          })}
        </ActivityTextAlternative>
      </ActivityCanvas>
      {hints.note}
    </>
  );
}

export function SqlPlaygroundActivity(props: SqlPlaygroundProps) {
  return props.preview ? <ShownQuery {...props} /> : <WrittenQuery {...props} />;
}
