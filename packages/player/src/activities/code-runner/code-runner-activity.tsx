"use client";

import { PROGRAM_LANGUAGES } from "@zoonk/core/library/activities/programs/program-languages";
import {
  type HelpLimit,
  WaitOverStatus,
  hasWayOn,
} from "@zoonk/learn/_components/help-limit-notice";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { Code } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { LessonHelpLimitNotice } from "../../lesson/_components/help-limit-notice";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { type ProgramRun } from "../_sandbox/run-program";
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

/**
 * Run's place: the bar with the notice of a refused run under it, or, for a refusal that offers a
 * way on, the notice in the bar's place. Those two share room that holds both, so the bar coming
 * back after a missed check, for the working code, moves nothing under them.
 */
function RunPlace({
  bar,
  limit,
  notice,
  showsBar,
}: {
  bar: React.ReactNode;
  limit: HelpLimit | null;
  notice: React.ReactNode;
  showsBar: boolean;
}) {
  if (!limit || !hasWayOn(limit)) {
    return (
      <>
        {bar}
        {notice}
      </>
    );
  }

  return (
    <div className="grid *:col-start-1 *:row-start-1">
      <div className={cn("flex flex-col gap-3", !showsBar && "invisible")}>{bar}</div>
      <div className={cn("flex flex-col gap-3", showsBar && "invisible")}>{notice}</div>
    </div>
  );
}

/** Start over's place after a miss, holding the room of both its labels. */
function SolutionToggle({
  onToggle,
  showsSolution,
}: {
  onToggle: () => void;
  showsSolution: boolean;
}) {
  const t = useExtracted();

  return (
    <Button
      className="text-start"
      icon={<Code aria-hidden="true" />}
      onClick={onToggle}
      size="lg"
      variant="outline"
    >
      <span className="grid *:col-start-1 *:row-start-1">
        <span className={cn(!showsSolution && "invisible")}>{t("Show your code")}</span>
        <span className={cn(showsSolution && "invisible")}>{t("Show working code")}</span>
      </span>
    </Button>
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
  enabled,
  fields,
  run,
}: {
  enabled: boolean;
  fields: CodeRunnerProps["content"]["fields"];
  run: ProgramRun | null;
}) {
  return enabled && run?.stop === "done"
    ? (mistakeFor(run.output, fields.mistakes)?.feedback ?? null)
    : null;
}

export function CodeRunnerActivity({
  answer,
  content,
  labelId,
  onAnswerChange,
  phase,
}: CodeRunnerProps) {
  const t = useExtracted();
  const { fields } = content;
  const { language } = fields;
  const isChecked = phase === "checked";
  const isExploring = phase === "explore";
  const [showsSolution, setShowsSolution] = useState(false);
  const [edits, setEdits] = useState<Record<number, string>>({});
  const programInput = useProgramInput({ input: fields.input, isChecked });
  const { activityInput } = programInput;
  const input = programInput.lines;
  // A run on the learner's own input can't print the expected output, so it's shown as it is.
  const onOwnInput = programInput.isEdited && !isExploring;
  const codeRun = useCodeRun({ activityInput, answer, isChecked, language, onAnswerChange });
  const { isRunning, isStale, limit, run } = codeRun;
  const shownRun = isStale ? null : run;
  const matches = run !== null && !onOwnInput && sameOutput(run.output, fields.expectedOutput);
  const edited = Object.keys(edits).length > 0;
  const base = baseProgram({ edited, fields, matches, phase });
  const program = showsSolution ? fields.solution : programWithEdits(base, edits);
  const count = program.split("\n").length;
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

  const canShowSolution = isChecked && !matches;
  const graded = !isExploring && !matches && !onOwnInput;
  const hint = authoredRunHint({ enabled: graded, fields, run: shownRun });

  function handleRun() {
    void codeRun.start({ code: program, input });
  }

  function edit(lineNumber: number, value: string) {
    const next = { ...edits, [lineNumber]: value };
    setEdits(next);
    codeRun.edit({ code: programWithEdits(base, next), input });
  }

  function reset() {
    setEdits({});
    programInput.reset();
    codeRun.reset();
  }

  return (
    <ActivityCanvas className="gap-3" labelId={labelId}>
      <CodeRunnerEditor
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
          onChange={(text) => codeRun.edit({ code: program, input: programInput.edit(text) })}
          isEdited={programInput.isEdited}
          onReset={() => codeRun.edit({ code: program, input: programInput.reset() })}
          value={programInput.text}
        />
      )}

      <RunPlace
        bar={
          <SandboxRunBar
            canRun={limit === null}
            isLocked={isChecked}
            hasRun={run !== null}
            isRunning={isRunning}
            isExploring={isExploring}
            onReset={hasUndo({ edited: edited || programInput.isEdited, run }) ? reset : undefined}
            onRetry={codeRun.runsOnServer ? handleRun : codeRun.retryRuntime}
            onRun={handleRun}
            problem={codeRun.problem}
            runtimeStatus={codeRun.runtimeStatus}
            swap={
              isExploring
                ? undefined
                : {
                    content: (
                      <SolutionToggle
                        onToggle={() => setShowsSolution(!showsSolution)}
                        showsSolution={showsSolution}
                      />
                    ),
                    isShown: canShowSolution,
                  }
            }
          />
        }
        limit={limit}
        notice={<RunLimit limit={limit} shortBreak={codeRun.shortBreak} />}
        showsBar={canShowSolution}
      />

      <CodeRunnerOutput
        expectedOutput={isExploring ? null : fields.expectedOutput}
        changed={whatChanged({ program, ran: codeRun.ran })}
        hint={hint}
        isForOwnInput={onOwnInput}
        isRunning={isRunning}
        isStale={isStale}
        language={language}
        problem={problem}
        run={run}
        status={status}
      />

      <ActivityTextAlternative>
        {isExploring
          ? t(
              "A {language} program of {count, plural, one {# line} other {# lines}}. Run it to see what it prints.",
              { count, language: runtimeName },
            )
          : t(
              "A {language} program of {count, plural, one {# line} other {# lines}}. Edit your lines, run it, and compare its output with the expected output: {expected}",
              { count, expected: fields.expectedOutput, language: runtimeName },
            )}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}
