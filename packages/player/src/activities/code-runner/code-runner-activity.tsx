"use client";

import { PROGRAM_LANGUAGES } from "@zoonk/core/library/activities/programs/program-languages";
import {
  type HelpLimit,
  WaitOverStatus,
  useHasWayOn,
} from "@zoonk/learn/_components/help-limit-notice";
import { CodeListing } from "@zoonk/learn/code/code-listing";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { z } from "zod";
import { LessonHelpLimitNotice } from "../../lesson/_components/help-limit-notice";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { type ProgramRun } from "../_sandbox/run-program";
import { useSandboxHints } from "../_sandbox/sandbox-hints";
import {
  SandboxRunBar,
  SolutionButton,
  useRunProblem,
  useRunStatus,
} from "../_sandbox/sandbox-run-bar";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { CodeRunnerEditor } from "./code-runner-editor";
import { CodeRunnerInput } from "./code-runner-input";
import { CodeRunnerOutput } from "./code-runner-output";
import { codeWork, programWithEdits, runHint, sameOutput } from "./code-runner-program";
import { type RunSource, useCodeRun } from "./use-code-run";
import { useProgramInput } from "./use-program-input";
import { useRunHintText } from "./use-run-hint-text";

const editsSchema = z.record(z.string(), z.string());

type CodeRunnerProps = ActivityRendererProps<"codeRunner">;

function learnerProgram({
  answer,
  edits,
  fields,
  matches,
  phase,
}: {
  answer: CodeRunnerProps["answer"];
  edits: Record<string, string>;
  fields: CodeRunnerProps["content"]["fields"];
  matches: boolean;
  phase: CodeRunnerProps["phase"];
}): string {
  if (phase === "checked" && answer?.kind === "output" && answer.source !== undefined) {
    return answer.source;
  }

  const reopenedRight = phase === "checked" && matches && Object.keys(edits).length === 0;

  return programWithEdits(
    phase === "explore" || reopenedRight ? fields.solution : fields.starterCode,
    edits,
  );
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

function hasUndo({ edited, run }: { edited: boolean; run: ProgramRun | null }) {
  return edited || run !== null;
}

/** What the learner changed since the run on screen: a run of the same code ran other input. */
function whatChanged({ program, ran }: { program: string; ran: RunSource | null }) {
  return ran?.code === program ? "input" : "code";
}

/** A finished run on the activity's own Input that missed: what it got wrong. */
function runHintFor({
  activityInput,
  fields,
  isExploring,
  onOwnInput,
  run,
}: {
  activityInput: readonly string[];
  fields: CodeRunnerProps["content"]["fields"];
  isExploring: boolean;
  onOwnInput: boolean;
  run: ProgramRun | null;
}) {
  return !isExploring && !onOwnInput && run?.stop === "done"
    ? runHint({
        expected: fields.expectedOutput,
        input: activityInput,
        mistakes: fields.mistakes,
        output: run.output,
        readLines: run.readLines,
      })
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
  isChecked,
  isExploring,
  onRun,
  onReset,
  solution,
}: Pick<
  React.ComponentProps<typeof SandboxRunBar>,
  "isExploring" | "onRun" | "onReset" | "solution"
> & { codeRun: ReturnType<typeof useCodeRun>; isChecked: boolean }) {
  const { limit, run, isRunning } = codeRun;
  const hasWayOn = useHasWayOn();

  if (codeRun.problem === "notHere" && !isChecked && !isExploring) {
    return <SolutionButton onClick={codeRun.showSolution} />;
  }

  return (
    <>
      <SandboxRunBar
        primary={!isExploring}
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

export function CodeRunnerActivity(props: CodeRunnerProps) {
  if (props.preview) {
    const { starterCode, language, fileName } = props.content.fields;
    return <CodeListing code={starterCode} language={language} label={fileName ?? language} />;
  }

  return <Exercise {...props} />;
}

function Exercise({ answer, content, labelId, onAnswerChange, phase }: CodeRunnerProps) {
  const { fields } = content;
  const { language } = fields;
  const isChecked = phase === "checked";
  const isExploring = phase === "explore";
  const [toggled, setToggled] = useState(false);
  const revealed = answer?.kind === "revealed";
  const showsSolution = isChecked && revealed !== toggled;
  const expected = isExploring ? null : fields.expectedOutput;
  const [edits, setEdits] = usePracticeState<Record<number, string>>("edits", editsSchema, {});
  const programInput = useProgramInput({ input: fields.input, showsSolution });
  const { activityInput, lines: input } = programInput;
  const onOwnInput = programInput.isEdited && !isExploring;

  const codeRun = useCodeRun({
    activityInput,
    answer,
    expected,
    isChecked,
    language,
    onAnswerChange,
  });

  const { isRunning, isStale, run } = codeRun;
  const shownRun = isStale || showsSolution ? null : run;
  const matches = answer?.kind === "output" && sameOutput(answer.output, fields.expectedOutput);
  const edited = Object.keys(edits).length > 0;
  const ownProgram = learnerProgram({ answer, edits, fields, matches, phase });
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

  const authored = useRunHintText(
    runHintFor({ activityInput, fields, isExploring, onOwnInput, run: isStale ? null : run }),
  );

  const hints = useSandboxHints({
    answer,
    authored,
    isRunning,
    onAnswerChange,
    phase,
    template: "codeRunner",
    work: () => codeWork({ edits, input, run: shownRun }),
  });

  function handleRun() {
    hints.change("run");
    void codeRun.start({ code: program, input }, hints.finish);
  }

  function edit(lineNumber: number, value: string) {
    const next = { ...edits, [lineNumber]: value };
    hints.change("edit");
    setEdits(next);
    codeRun.edit({ code: programWithEdits(ownProgram, next), input });
  }

  function reset() {
    hints.change("edit");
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
          focus={hints.focus}
          onChange={(text) => {
            hints.change("edit");
            codeRun.edit({ code: program, input: programInput.edit(text) });
          }}
          isEdited={programInput.isEdited}
          onReset={() => {
            hints.change("edit");
            codeRun.edit({ code: program, input: programInput.reset() });
          }}
          value={programInput.text}
        />
      )}

      <ProgramControls
        codeRun={codeRun}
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
        revealed={revealed}
        expectedOutput={expected}
        changed={whatChanged({ program, ran: codeRun.ran })}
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
        expected={expected}
        language={runtimeName}
      />
    </ActivityCanvas>
  );
}
