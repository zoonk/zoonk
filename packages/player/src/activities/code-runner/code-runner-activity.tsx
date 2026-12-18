"use client";

import { PROGRAM_LANGUAGES } from "@zoonk/core/library/activities/programs/program-languages";
import {
  type HelpLimit,
  WaitOverStatus,
  hasWayOn,
} from "@zoonk/learn/_components/help-limit-notice";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { LessonHelpLimitNotice } from "../../lesson/_components/help-limit-notice";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { type ProgramRun } from "../_sandbox/run-program";
import { useSandboxHints } from "../_sandbox/sandbox-hints";
import { SandboxRunBar, useRunProblem, useRunStatus } from "../_sandbox/sandbox-run-bar";
import { type ActivityRendererProps } from "../activity-renderer";
import { CodeRunnerEditor } from "./code-runner-editor";
import { CodeRunnerInput } from "./code-runner-input";
import { CodeRunnerOutput } from "./code-runner-output";
import { mistakeFor, programWithEdits, sameOutput } from "./code-runner-program";
import { type RunSource, useCodeRun } from "./use-code-run";
import { useProgramInput } from "./use-program-input";

type CodeRunnerProps = ActivityRendererProps<"codeRunner">;

/** A right answer opened again keeps only its output, so the program that prints it is the solution. */
function baseProgram({
  edited,
  fields,
  matches,
  phase,
}: {
  edited: boolean;
  fields: CodeRunnerProps["content"]["fields"];
  matches: boolean;
  phase: CodeRunnerProps["phase"];
}): string {
  const reopenedRight = phase === "checked" && matches && !edited;
  return phase === "explore" || reopenedRight ? fields.solution : fields.starterCode;
}

/** A refused run's notice, which stays once the answer is checked. */
function RunLimit({ limit, shortBreak }: { limit: HelpLimit | null; shortBreak: boolean }) {
  return (
    <>
      <div aria-live="polite" className="empty:hidden">
        {limit && <LessonHelpLimitNotice actionSize="lg" kind="runs" limit={limit} />}
      </div>

      {shortBreak && <WaitOverStatus over={limit === null} />}
    </>
  );
}

function finishedReads(run: ProgramRun | null) {
  return run?.stop === "done" ? run.readLines : null;
}

function hasUndo({ edited, run }: { edited: boolean; run: ProgramRun | null }) {
  return edited || run !== null;
}

/** What the learner changed since the run on screen: a run of the same code ran other input. */
function whatChanged({ program, ran }: { program: string; ran: RunSource | null }) {
  return ran?.code === program ? "input" : "code";
}

function authoredRunHint({
  isExploring,
  matches,
  onOwnInput,
  fields,
  run,
}: {
  isExploring: boolean;
  matches: boolean;
  onOwnInput: boolean;
  fields: CodeRunnerProps["content"]["fields"];
  run: ProgramRun | null;
}) {
  return !isExploring && !matches && !onOwnInput && run?.stop === "done"
    ? (mistakeFor(run.output, fields.mistakes)?.feedback ?? null)
    : null;
}

function ProgramAlternative({
  count,
  expected,
  language,
}: {
  count: number;
  expected: string | null;
  language: string;
}) {
  const t = useExtracted();

  return (
    <ActivityTextAlternative>
      {expected === null
        ? t(
            "A {language} program of {count, plural, one {# line} other {# lines}}. Run it to see what it prints.",
            { count, language },
          )
        : t(
            "A {language} program of {count, plural, one {# line} other {# lines}}. Edit your lines, run it, and compare its output with the expected output: {expected}",
            { count, expected, language },
          )}
    </ActivityTextAlternative>
  );
}

function ProgramControls({
  codeRun,
  hint,
  isChecked,
  isExploring,
  onRun,
  onReset,
  solution,
}: Pick<
  React.ComponentProps<typeof SandboxRunBar>,
  "hint" | "isExploring" | "onRun" | "onReset" | "solution"
> & { codeRun: ReturnType<typeof useCodeRun>; isChecked: boolean }) {
  const { limit, run, isRunning } = codeRun;

  return (
    <>
      <SandboxRunBar
        primary={!isExploring}
        hint={hint}
        notice={
          limit && hasWayOn(limit) ? (
            <RunLimit limit={limit} shortBreak={codeRun.shortBreak} />
          ) : null
        }
        canRun={limit === null}
        isLocked={isChecked}
        hasRun={run !== null}
        isRunning={isRunning}
        isExploring={isExploring}
        onReset={onReset}
        onRetry={codeRun.runsOnServer ? onRun : codeRun.retryRuntime}
        onRun={onRun}
        problem={codeRun.problem}
        runtimeStatus={codeRun.runtimeStatus}
        solution={solution}
      />
      {(!limit || !hasWayOn(limit)) && <RunLimit limit={limit} shortBreak={codeRun.shortBreak} />}
    </>
  );
}

function codeWork({
  edits,
  input,
  run,
}: {
  edits: Record<number, string>;
  input: readonly string[];
  run: ProgramRun | null;
}) {
  return {
    edits: Object.entries(edits).map(([line, text]) => ({ line: Number(line), text })),
    input: [...input],
    kind: "code" as const,
    run: run
      ? { error: run.error?.message ?? null, output: run.output, readLines: run.readLines }
      : null,
  };
}

export function CodeRunnerActivity({
  answer,
  content,
  labelId,
  onAnswerChange,
  phase,
}: CodeRunnerProps) {
  const { fields } = content;
  const { language } = fields;
  const isChecked = phase === "checked";
  const isExploring = phase === "explore";
  const [toggled, setToggled] = useState(false);
  const showsSolution = isChecked && (answer?.kind === "revealed") !== toggled;
  const [edits, setEdits] = useState<Record<number, string>>({});
  const programInput = useProgramInput({ input: fields.input, showsSolution });
  const { activityInput, lines: input } = programInput;
  const onOwnInput = programInput.isEdited && !isExploring;

  const codeRun = useCodeRun({
    activityInput,
    answer,
    expected: isExploring ? null : fields.expectedOutput,
    isChecked,
    language,
    onAnswerChange,
  });

  const { isRunning, isStale, run } = codeRun;
  const shownRun = isStale || showsSolution ? null : run;
  const matches = answer?.kind === "output" && sameOutput(answer.output, fields.expectedOutput);
  const edited = Object.keys(edits).length > 0;
  const base = baseProgram({ edited, fields, matches, phase });
  const ownProgram = programWithEdits(base, edits);
  const program = showsSolution ? fields.solution : ownProgram;

  const runtimeName = PROGRAM_LANGUAGES[language].name;

  const problem = useRunProblem({
    problem: codeRun.problem,
    runtimeName,
    runtimeStatus: codeRun.runtimeStatus,
  });

  const status = useRunStatus({
    isRunning,
    phase: codeRun.phase,
    runtimeStatus: codeRun.runtimeStatus,
  });

  const hints = useSandboxHints({
    answer,
    authored: authoredRunHint({
      fields,
      isExploring,
      matches,
      onOwnInput,
      run: isStale ? null : run,
    }),
    isRunning,
    onAnswerChange,
    phase,
    template: "codeRunner",
    work: () => codeWork({ edits, input, run: shownRun }),
  });

  function handleRun() {
    hints.change("outputRow");
    void codeRun.start({ code: program, input }, hints.finish);
  }

  function edit(lineNumber: number, value: string) {
    const next = { ...edits, [lineNumber]: value };
    hints.change("line", lineNumber);
    setEdits(next);
    codeRun.edit({ code: programWithEdits(base, next), input });
  }

  function reset() {
    hints.change("reset");
    setEdits({});
    programInput.reset();
    codeRun.reset();
  }

  return (
    <ActivityCanvas className="gap-3" labelId={labelId}>
      <CodeRunnerEditor
        focus={hints.focus}
        ownProgram={ownProgram}
        errorLine={shownRun?.error?.line}
        fields={fields}
        isChecked={isChecked}
        isExploring={isExploring}
        onEdit={edit}
        onRun={handleRun}
        program={program}
        showsSolution={showsSolution}
      />

      {activityInput.length > 0 && (
        <CodeRunnerInput
          isLocked={isChecked}
          marks={
            codeRun.runsOnServer
              ? null
              : { count: input.length, readLines: finishedReads(shownRun) }
          }
          focus={hints.focus}
          onChange={(text) => {
            hints.editInput(input, text);
            codeRun.edit({ code: program, input: programInput.edit(text) });
          }}
          isEdited={programInput.isEdited}
          onReset={() => {
            hints.change("input");
            codeRun.edit({ code: program, input: programInput.reset() });
          }}
          value={programInput.text}
        />
      )}

      <ProgramControls
        codeRun={codeRun}
        hint={hints.button}
        isChecked={isChecked}
        isExploring={isExploring}
        onRun={handleRun}
        onReset={hasUndo({ edited: edited || programInput.isEdited, run }) ? reset : undefined}
        solution={{
          available: isChecked && !matches,
          onToggle: () => setToggled(!toggled),
          showsSolution,
        }}
      />
      <CodeRunnerOutput
        expectedOutput={isExploring ? null : fields.expectedOutput}
        changed={whatChanged({ program, ran: codeRun.ran })}
        focus={hints.focus}
        isForOwnInput={onOwnInput}
        isRunning={isRunning}
        isStale={isStale}
        language={language}
        problem={problem}
        run={run}
        showsSolution={showsSolution}
        status={status}
      />

      {hints.note}
      <ProgramAlternative
        count={program.split("\n").length}
        expected={isExploring ? null : fields.expectedOutput}
        language={runtimeName}
      />
    </ActivityCanvas>
  );
}
