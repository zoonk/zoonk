import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { stdinText } from "./program-input";
import { PROGRAM_LANGUAGES, type SandboxLanguage } from "./program-languages";
import { MAX_PROGRAM_OUTPUT_LENGTH } from "./program-limits";
import { type CodeRunPhase, type CodeRunResult } from "./sandbox-contract";
import { type ProgramSandbox } from "./sandbox-driver";
import { SANDBOX_TOOLCHAINS, compileSeconds, runSeconds } from "./sandbox-languages";
import { SANDBOX_STAGING_DIR, SANDBOX_STDIN_FILE, SANDBOX_WRAPPER_PATH } from "./sandbox-wrapper";

type Phase = (phase: CodeRunPhase) => void;
type CommandPhase = "compile" | "run";
type Stage = { exitCode: number; stderr: string; stdout: string };

// Bound the VM writes while leaving room for UTF-8 sequences at the character limit.
const MAX_UTF8_BYTES_PER_CHARACTER = 4;
const STREAM_CAP_BYTES = MAX_PROGRAM_OUTPUT_LENGTH * MAX_UTF8_BYTES_PER_CHARACTER + 1;
const WRAPPER_FAILED = 125;
const SIGNAL_KILLED = 137;

const ERROR_LABEL = /^(?:error|warning)(?:\[\w+\]| \w+)?:\s*/iu;
const SANDBOX_WORK_DIRECTORY = /\/var\/tmp\/zoonk-code\/[a-f\d-]{36}\//gu;
/** F#'s `--flaterrors` joins a diagnostic's lines with this separator instead of a space. */
const LINE_SEPARATOR = "\u001D";

/**
 * The one line that names what went wrong, without the file and position the editor already
 * marks and without the compiler's severity label, since clients show only it beside the line
 * it points at.
 */
function errorMessage(errorLine: RegExp, errorOutput: string) {
  const lines = errorOutput
    .split("\n")
    .map((text) => text.replaceAll(LINE_SEPARATOR, " ").replaceAll(/\s+/gu, " ").trim())
    // Go heads its diagnostics with the package being built ("# command-line-arguments").
    .filter((text) => text && !text.startsWith("#"));

  const named =
    lines.find((text) =>
      /error|^panic:|^exception in thread |^unhandled exception\./iu.test(text),
    ) ?? lines[0];

  if (!named) {
    return "The program stopped with an error";
  }

  const position = errorLine.exec(named);
  const afterPosition = position ? named.slice(position.index + position[0].length) : named;
  const text = afterPosition.replace(/^[\s\d,:)]*/u, "") || named;

  return text.replace(ERROR_LABEL, "") || named;
}

export function sandboxRunError(language: SandboxLanguage, errorOutput: string) {
  const toolchain = SANDBOX_TOOLCHAINS[language];
  const diagnostics = errorOutput.replaceAll(SANDBOX_WORK_DIRECTORY, "");
  const line = Number(toolchain.errorLine.exec(diagnostics)?.groups?.line) || null;
  const matched = toolchain.errorMessage?.exec(diagnostics)?.groups;

  return {
    line,
    message: matched?.message
      ? [matched.message, matched.detail]
          .filter(Boolean)
          .join(", ")
          .replace(/^(?<label>\w+:)[ \t]+/u, "$<label> ")
      : errorMessage(toolchain.errorLine, diagnostics),
  };
}

async function runStage({
  argv,
  phase,
  runId,
  sandbox,
  seconds,
}: {
  argv: readonly string[];
  phase: CommandPhase;
  runId: string;
  sandbox: ProgramSandbox;
  seconds: number;
}): Promise<Stage> {
  const exitCode = await sandbox.run({
    args: [phase, runId, String(seconds), String(STREAM_CAP_BYTES), ...argv],
    cmd: SANDBOX_WRAPPER_PATH,
    sudo: true,
  });

  if (exitCode === WRAPPER_FAILED) {
    throw new Error("Program sandbox wrapper could not run or clean up");
  }

  const prefix = `${SANDBOX_STAGING_DIR}/${runId}/${phase}`;

  const [stdout, stderr] = await Promise.all([
    sandbox.read(`${prefix}.stdout`),
    sandbox.read(`${prefix}.stderr`),
  ]);

  return { exitCode, stderr, stdout };
}

type Stop = Exclude<CodeRunResult["stop"], "unavailable">;

/** Only a program's own run can flood the output; a compiler's diagnostics are capped and shown. */
function stopOf({ compile, run }: { compile: Stage | null; run: Stage | null }): Stop {
  if (!run) {
    return compile?.exitCode === SIGNAL_KILLED ? "timeout" : "error";
  }

  if (run.stdout.length + run.stderr.length > MAX_PROGRAM_OUTPUT_LENGTH) {
    return "tooMuchOutput";
  }

  if (run.exitCode === SIGNAL_KILLED) {
    return "timeout";
  }

  return run.exitCode === 0 ? "done" : "error";
}

function resultOf({
  compile,
  run,
  runId,
  language,
}: {
  compile: Stage | null;
  run: Stage | null;
  runId: string;
  language: SandboxLanguage;
}): CodeRunResult {
  const output = run?.stdout ?? "";
  const errors = run?.stderr ?? (compile?.stdout ?? "") + (compile?.stderr ?? "");

  const stop = stopOf({ compile, run });

  const cappedOutput = output.slice(0, MAX_PROGRAM_OUTPUT_LENGTH).toWellFormed();

  const errorOutput = errors
    .slice(0, MAX_PROGRAM_OUTPUT_LENGTH - cappedOutput.length)
    .toWellFormed();

  return {
    error: stop === "error" ? sandboxRunError(language, errorOutput) : null,
    errorOutput,
    output: cappedOutput,
    runId,
    stop,
  };
}

function sandboxCommand(sandbox: ProgramSandbox, args: string[]) {
  return sandbox.run({ args, cmd: SANDBOX_WRAPPER_PATH, sudo: true });
}

export async function executeSandboxProgram({
  code,
  input = [],
  language,
  onPhase,
  runId,
  sandbox,
}: {
  code: string;
  input?: readonly string[];
  language: SandboxLanguage;
  onPhase?: Phase;
  runId: string;
  sandbox: ProgramSandbox;
}): Promise<CodeRunResult> {
  const { fileName } = PROGRAM_LANGUAGES[language];
  const toolchain = SANDBOX_TOOLCHAINS[language];
  const files = Object.entries({ ...toolchain.files, [fileName]: code });

  const executed = await safeAsync(async () => {
    await sandbox.write([
      ...files.map(([name, content]) => ({
        content,
        path: `${SANDBOX_STAGING_DIR}/${runId}/${name}`,
      })),
      { content: stdinText(input), path: `${SANDBOX_STAGING_DIR}/${runId}/${SANDBOX_STDIN_FILE}` },
    ]);

    if ((await sandboxCommand(sandbox, ["prepare", runId, ...files.map(([name]) => name)])) !== 0) {
      throw new Error("Program sandbox could not prepare the working directory");
    }

    if (toolchain.compile) {
      onPhase?.("compiling");
    }

    const compile = toolchain.compile
      ? await runStage({
          argv: toolchain.compile,
          phase: "compile",
          runId,
          sandbox,
          seconds: compileSeconds(language),
        })
      : null;

    if (compile && compile.exitCode !== 0) {
      return resultOf({ compile, language, run: null, runId });
    }

    onPhase?.("running");

    const run = await runStage({
      argv: toolchain.run,
      phase: "run",
      runId,
      sandbox,
      seconds: runSeconds(language),
    });

    return resultOf({ compile, language, run, runId });
  });

  const cleaned = await safeAsync(() => sandboxCommand(sandbox, ["clean", runId]));

  if (executed.error) {
    throw executed.error;
  }

  if (cleaned.data !== 0) {
    throw new Error("Program sandbox could not remove the working directory", {
      cause: cleaned.error,
    });
  }

  return executed.data;
}
