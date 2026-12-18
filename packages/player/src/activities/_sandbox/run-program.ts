import { formatConsoleArgs } from "@zoonk/core/library/activities/programs/console-values";
import {
  MAX_PROGRAM_OUTPUT_LENGTH,
  capProgramText,
} from "@zoonk/core/library/activities/programs/program-limits";
import { parsePythonError } from "@zoonk/core/library/activities/programs/python-error";
import { type SandboxMessage, runInSandbox } from "./sandbox-host";

type ProgramLanguage = "html" | "javascript" | "python";

type ProgramStop = "done" | "error" | "timeout" | "tooMuchOutput" | "unavailable";

export type ProgramRun = {
  error: { line: number | null; message: string } | null;
  errorOutput: string;
  output: string;
  readLines: number | null;
  stop: ProgramStop;
};

function messageText(message: SandboxMessage): string {
  if (message.type === "log") {
    return `${formatConsoleArgs(message.args)}\n`;
  }

  return message.type === "output" ? message.text : "";
}

/** `input` is the lines the program reads, in order; past the last one, input ends. */
export async function runProgram({
  code,
  input = [],
  language,
}: {
  code: string;
  input?: readonly string[];
  language: ProgramLanguage;
}): Promise<ProgramRun> {
  if (language === "html") {
    const { htmlTree } = await import("@zoonk/core/library/activities/programs/html-tree");
    const { status, output } = htmlTree(code);
    return { error: null, errorOutput: "", output, readLines: null, stop: status };
  }

  const streams = { stderr: "", stdout: "" };
  const flags = { flooded: false };

  const outcome = await runInSandbox({
    kind: language,
    onMessage: (message) => {
      if (message.type !== "log" && message.type !== "output") {
        return true;
      }

      streams[message.stream] += messageText(message);
      flags.flooded = streams.stdout.length + streams.stderr.length > MAX_PROGRAM_OUTPUT_LENGTH;
      return !flags.flooded;
    },
    payload: { code, input },
  });

  const base = {
    errorOutput: capProgramText(streams.stderr),
    output: capProgramText(streams.stdout),
    readLines: "readLines" in outcome ? (outcome.readLines ?? null) : null,
  };

  if (outcome.status === "error") {
    const error =
      language === "python"
        ? parsePythonError(outcome.message)
        : { line: outcome.line, message: outcome.message };

    return { ...base, error: { ...error, message: capProgramText(error.message) }, stop: "error" };
  }

  if (outcome.status === "done") {
    return { ...base, error: null, stop: flags.flooded ? "tooMuchOutput" : "done" };
  }

  return { ...base, error: null, stop: outcome.status };
}
