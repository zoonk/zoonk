"use client";

import { PROGRAM_LANGUAGES } from "@zoonk/core/library/activities/programs/program-languages";
import {
  type HelpLimit,
  WaitOverStatus,
  useHasWayOn,
} from "@zoonk/learn/_components/help-limit-notice";
import { playSound } from "@zoonk/ui/lib/sounds";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { z } from "zod";
import { LessonHelpLimitNotice } from "../../lesson/_components/help-limit-notice";
import { TryResult } from "../../lesson/feedback/try-result";
import { useLessonPlayerConfig } from "../../lesson/lesson-player-context";
import { ActivityBarAction } from "../_components/activity-bar-action";
import {
  ACTIVITY_BOX_CLASS,
  ActivityCanvas,
  ActivityTextAlternative,
} from "../_components/activity-canvas";
import { ShownResult } from "../_components/shown-result";
import { RunFailure } from "../_sandbox/run-failure";
import { useSandboxHints } from "../_sandbox/sandbox-hints";
import {
  SandboxRunAction,
  SandboxRunButton,
  useRunProblem,
  useRunStatus,
} from "../_sandbox/sandbox-run-bar";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { CodeRunnerEditor } from "./code-runner-editor";
import { codeWork, programWithEdits, sameOutput, screenLines } from "./code-runner-program";
import { ProgramScreen } from "./program-screen";
import { useCodeRun } from "./use-code-run";
import { useRunWords } from "./use-run-words";

const editsSchema = z.record(z.string(), z.string());

type CodeRunnerProps = ActivityRendererProps<"codeRunner">;

const NO_INPUT: readonly string[] = [];

/** A refused run's notice. */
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

/** What somebody using the program types: it's part of the case, so nothing here changes it. */
function ProgramInput({ lines }: { lines: readonly string[] }) {
  const t = useExtracted();

  return (
    <div className={`${ACTIVITY_BOX_CLASS} flex flex-col gap-1 px-3 py-2.5`}>
      <p className="text-muted-foreground text-xs font-medium">{t("Input")}</p>
      <pre
        className="font-mono text-sm leading-6 tracking-normal wrap-anywhere whitespace-pre-wrap"
        dir="ltr"
        translate="no"
      >
        {lines.join("\n")}
      </pre>
    </div>
  );
}

function useProgram({ answer, content, phase, preview }: CodeRunnerProps) {
  const { fields } = content;
  const [edits, setEdits] = usePracticeState<Record<number, string>>("edits", editsSchema, {});
  const isChecked = phase === "checked";
  const revealed = answer?.kind === "revealed";

  function program() {
    if (isChecked && revealed) {
      return fields.solution;
    }

    if (isChecked && answer?.kind === "output" && answer.source !== undefined) {
      return answer.source;
    }

    const isRight = answer?.kind === "output" && sameOutput(answer.output, fields.expectedOutput);
    const reopenedRight = isChecked && isRight && Object.keys(edits).length === 0;

    return programWithEdits(
      phase === "explore" || reopenedRight ? fields.solution : fields.starterCode,
      edits,
    );
  }

  return {
    code: program(),
    edits,
    /** Null where there's nothing to match: the learner only sees what the program does. */
    expected: phase === "explore" || preview ? null : fields.expectedOutput,
    revealed,
    setEdits,
  };
}

/** Run, or what takes its place, where the screen's main action is. */
function RunAction({
  codeRun,
  onRun,
}: {
  codeRun: ReturnType<typeof useCodeRun>;
  onRun: () => void;
}) {
  const t = useExtracted();
  const hasWayOn = useHasWayOn();
  const { limit } = codeRun;

  if (codeRun.problem === "notHere") {
    return <ActivityBarAction onPress={codeRun.showSolution}>{t("Solution")}</ActivityBarAction>;
  }

  if (limit && hasWayOn(limit)) {
    return null;
  }

  return (
    <SandboxRunAction
      canRun={limit === null}
      isRunning={codeRun.isRunning}
      onRetry={codeRun.runsOnServer ? onRun : codeRun.retryRuntime}
      onRun={onRun}
      problem={codeRun.problem}
      runtimeStatus={codeRun.runtimeStatus}
    />
  );
}

/** The program with its last run, as the screen shows it. */
function useRunnableProgram(props: CodeRunnerProps) {
  const { answer, content, onAnswerChange, phase } = props;
  const { input = NO_INPUT, language, mistakes } = content.fields;
  const isChecked = phase === "checked";
  const program = useProgram(props);
  const { code, expected, revealed } = program;
  const codeRun = useCodeRun({ answer, expected, input, isChecked, language, onAnswerChange });
  const { isJudged, isRunning, isStale, run } = codeRun;
  const shownRun = (isStale && isJudged) || (isChecked && revealed) ? null : run;
  const settledRun = isJudged && !isRunning ? shownRun : null;
  const words = useRunWords({ expected, input, language, mistakes, run: settledRun });

  return { ...program, code, codeRun, input, settledRun, shownRun, words };
}

/** What a run did, on the program's screen, and anything that kept it from running. */
function RunOutcome({
  content,
  isChecked,
  isShown,
  program: { codeRun, expected, shownRun, words },
  wasShown,
}: Pick<CodeRunnerProps, "content"> & {
  isChecked: boolean;
  /** Only watched, so the screen holds the room of what it'll print. */
  isShown: boolean;
  program: ReturnType<typeof useRunnableProgram>;
  /** The learner already watched it, so what it printed is there before it runs again. */
  wasShown: boolean;
}) {
  const { expectedOutput, language } = content.fields;
  const { isJudged, isRunning, phase, runtimeStatus } = codeRun;
  const runtimeName = PROGRAM_LANGUAGES[language].name;
  const problem = useRunProblem({ problem: codeRun.problem, runtimeName, runtimeStatus });
  const status = useRunStatus({ isRunning: isRunning && isJudged, phase, runtimeStatus });
  const before = wasShown && !isRunning ? expectedOutput : null;

  return (
    <>
      <ProgramScreen
        isGoal={expected !== null}
        isJudged={isJudged && shownRun !== null}
        lines={screenLines({ expected, output: shownRun ? shownRun.output : before })}
        room={isShown ? screenLines({ expected: expectedOutput, output: null }).length : 1}
        status={status}
      />

      {!isChecked && <RunLimit limit={codeRun.limit} shortBreak={codeRun.shortBreak} />}

      {problem && (
        <RunFailure role="alert" tone={problem.tone}>
          {problem.text}
        </RunFailure>
      )}

      {words && expected === null && (
        <RunFailure role="status" tone="error">
          {words.line}
        </RunFailure>
      )}
    </>
  );
}

/** What the bar does: runs the program, or says what a run in front of the learner did. */
function ProgramBar({
  onRun,
  preview,
  program: { codeRun, settledRun, words },
  shown,
}: Pick<CodeRunnerProps, "preview" | "shown"> & {
  onRun: () => void;
  program: ReturnType<typeof useRunnableProgram>;
}) {
  const isWatched = preview && (settledRun !== null || (shown?.isDone && !codeRun.isRunning));

  return (
    <>
      {words && !preview && <TryResult {...words} />}
      {!isWatched && <RunAction codeRun={codeRun} onRun={onRun} />}
      {isWatched && shown && <ShownResult onReplay={onRun} shown={shown} />}
    </>
  );
}

/**
 * A program and the screen it prints on. The learner watches it run (`preview`), then changes a line
 * and runs it until it prints what it should.
 */
export function CodeRunnerActivity(props: CodeRunnerProps) {
  const { answer, content, labelId, onAnswerChange, phase, preview = false, shown } = props;
  const { soundsEnabled } = useLessonPlayerConfig();
  const [touched, setTouched] = useState(false);
  const program = useRunnableProgram(props);
  const { code, codeRun, edits, expected, input, revealed, settledRun } = program;
  const isAnswering = phase === "answering";

  const hints = useSandboxHints({
    answer,
    isRunning: codeRun.isRunning,
    onAnswerChange,
    phase,
    template: "codeRunner",
    work: () => codeWork({ edits, input, run: settledRun }),
  });

  function handleRun() {
    setTouched(true);
    hints.change("run");

    void codeRun.start(code, (progress) => {
      playSound("miss", { silent: !soundsEnabled });
      hints.finish(progress);
    });
  }

  function edit(lineNumber: number, value: string) {
    const next = { ...edits, [lineNumber]: value };
    setTouched(true);
    hints.change("edit");
    program.setEdits(next);
    codeRun.edit(programWithEdits(code, next));
  }

  return (
    <>
      <ActivityCanvas className="gap-3" labelId={labelId}>
        <CodeRunnerEditor
          code={code}
          errorLine={settledRun?.error?.line}
          fields={content.fields}
          focus={hints.focus}
          hasFields={!preview}
          isEditable={phase !== "checked" && !preview}
          onEdit={edit}
          onRun={handleRun}
          showsHand={isAnswering && !touched && Object.keys(edits).length === 0}
          showsSolution={phase === "checked" && revealed}
        />

        {input.length > 0 && <ProgramInput lines={input} />}

        {phase === "explore" && (
          <SandboxRunButton
            hasRun={codeRun.run !== null}
            isRunning={codeRun.isRunning}
            onRetry={codeRun.runsOnServer ? handleRun : codeRun.retryRuntime}
            onRun={handleRun}
            problem={codeRun.problem}
            runtimeStatus={codeRun.runtimeStatus}
          />
        )}

        <RunOutcome
          content={content}
          isChecked={phase === "checked"}
          isShown={preview}
          program={program}
          wasShown={shown?.isDone ?? false}
        />

        {isAnswering && (
          <ProgramBar onRun={handleRun} preview={preview} program={program} shown={shown} />
        )}

        <ProgramAlternative
          count={code.split("\n").length}
          expected={expected}
          language={PROGRAM_LANGUAGES[content.fields.language].name}
        />
      </ActivityCanvas>
      {!preview && hints.note}
    </>
  );
}
