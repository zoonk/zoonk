"use client";

import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import {
  type ProgramLanguage,
  isCodeTooLong,
  isSandboxLanguage,
} from "@zoonk/core/library/activities/programs/program-languages";
import { type CodeRunPhase } from "@zoonk/core/library/activities/programs/sandbox-contract";
import { type HelpLimit, useLiveLimit } from "@zoonk/learn/_components/help-limit-notice";
import { timedSlowDown } from "@zoonk/learn/_components/slow-down-end";
import { wait } from "@zoonk/utils/wait";
import { useRef, useState } from "react";
import { useLessonPlayerConfig } from "../../lesson/lesson-player-context";
import { type CodeRunOutcome } from "../../lesson/lesson-player-types";
import { useCheckWhenAnswered } from "../../lesson/use-check-when-answered";
import { runOnServer } from "../_sandbox/run-on-server";
import { type ProgramRun, runProgram } from "../_sandbox/run-program";
import { type ServerRunProblem } from "../_sandbox/sandbox-run-bar";
import { useEditorRun } from "../_sandbox/use-editor-run";
import { useSandboxRuntime } from "../_sandbox/use-sandbox-runtime";
import { useReducedMotion } from "../_utils/use-reduced-motion";
import { matchingLines, printTime, sameOutput } from "./code-runner-program";

type RunOutcome =
  | { result: ProgramRun & { runId?: string }; status: "finished" }
  | Exclude<CodeRunOutcome, { status: "alreadyRunning" | "finished" }>;

function runFromAnswer(answer: ActivityAnswer | null): ProgramRun | null {
  return answer?.kind === "output"
    ? { error: null, errorOutput: "", output: answer.output, readLines: null, stop: "done" }
    : null;
}

/**
 * Runs the learner's program on this device, or on our servers for a language that needs them.
 * There, `phase` is what the run is doing, `problem` why it didn't come back, and `limit` a refused
 * run, which holds the next run back until it ends; a run whose answer never arrived is sent again
 * under its request, so the server answers it once. What it printed lands line by line, and only then
 * is it judged.
 */
export function useCodeRun({
  expected,
  input,
  answer,
  isChecked,
  language,
  onAnswerChange,
}: {
  expected: string | null;
  input: readonly string[];
  answer: ActivityAnswer | null;
  isChecked: boolean;
  language: ProgramLanguage;
  onAnswerChange: (answer: ActivityAnswer | null) => void;
}) {
  const { adapters, lesson, track } = useLessonPlayerConfig();

  const check = useCheckWhenAnswered(
    answer?.kind === "output" || answer?.kind === "revealed" ? answer : null,
  );

  const runsOnServer = isSandboxLanguage(language);
  const runtime = useSandboxRuntime(runsOnServer ? null : language);
  const [run, setRun] = useState<ProgramRun | null>(() => runFromAnswer(answer));
  const [phase, setPhase] = useState<CodeRunPhase>("starting");
  const [problem, setProblem] = useState<ServerRunProblem | null>(null);
  const [refusal, setRefusal] = useState<HelpLimit | null>(null);
  const limit = useLiveLimit(refusal);
  const retry = useRef<{ code: string; requestId: string } | null>(null);
  const reducedMotion = useReducedMotion();
  const [isJudged, setIsJudged] = useState(true);
  const editorRun = useEditorRun({ isChecked, onAnswerChange });

  async function runProgramOnce(code: string, started: number): Promise<RunOutcome> {
    if (!isSandboxLanguage(language)) {
      return { result: await runProgram({ code, input, language }), status: "finished" };
    }

    if (isCodeTooLong(code)) {
      return { status: "tooLong" };
    }

    const requestId = retry.current?.code === code ? retry.current.requestId : crypto.randomUUID();

    const outcome = await runOnServer({
      code,
      input,
      keepWaiting: () => editorRun.isActive(started),
      language,
      onPhase: setPhase,
      requestId,
      runCode: adapters.runCode,
    });

    const mayHaveRun = outcome.status === "offline" || outcome.status === "serverError";
    retry.current = mayHaveRun ? { code, requestId } : null;

    return outcome.status === "finished"
      ? { result: { ...outcome.result, readLines: null }, status: "finished" }
      : outcome;
  }

  async function start(code: string, finish: (run: { error: boolean; matches: number[] }) => void) {
    if (runsOnServer && !adapters.runCode) {
      setProblem("notHere");
      return;
    }

    const started = isChecked || limit ? null : editorRun.start();

    if (started === null) {
      return;
    }

    setPhase("starting");
    setProblem(null);
    setRefusal(null);

    const outcome = await runProgramOnce(code, started);

    if (outcome.status === "finished" && editorRun.isActive(started)) {
      setRun(outcome.result);
      setIsJudged(false);
      await wait(reducedMotion ? 0 : printTime(outcome.result.output));
    }

    if (!editorRun.finish(started)) {
      return;
    }

    if (outcome.status === "offline" || outcome.status === "tooLong") {
      setProblem(outcome.status);
      return;
    }

    if (outcome.status === "serverError" || outcome.status === "unavailable") {
      setProblem("unavailable");
      return;
    }

    if (outcome.status !== "finished") {
      setRefusal(timedSlowDown(outcome));
      return;
    }

    showResult(outcome.result, code, finish);
  }

  function showResult(
    result: ProgramRun & { runId?: string },
    code: string,
    finish: (run: { error: boolean; matches: number[] }) => void,
  ) {
    setIsJudged(true);
    const current = editorRun.show(code, null);

    if (!current || expected === null || result.stop === "unavailable") {
      return;
    }

    const done = result.stop === "done";

    if (done && sameOutput(result.output, expected)) {
      onAnswerChange({
        kind: "output",
        output: result.output,
        source: code,
        ...(result.runId && { runId: result.runId }),
      });

      check();

      track({
        name: "Activity Self Checked",
        properties: { lesson_id: lesson.id, template: "codeRunner" },
      });

      return;
    }

    finish({
      error: !done,
      matches: done ? matchingLines({ expected, output: result.output }) : [],
    });
  }

  return {
    edit: editorRun.edit,
    isJudged,
    isRunning: editorRun.isRunning,
    isStale: editorRun.isStale,
    limit,
    phase: runsOnServer ? phase : undefined,
    problem,
    retryRuntime: runtime.retry,
    run,
    runsOnServer,
    runtimeStatus: runtime.status,
    shortBreak: refusal?.status === "slowDown",
    showSolution: () => {
      onAnswerChange({ kind: "revealed" });
      check();
    },
    start,
  };
}
