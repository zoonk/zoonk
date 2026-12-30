import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export type SeatEffort = "none" | "low" | "medium" | "high" | "xhigh" | "max";

export type SeatPicture = { base64: string; mediaType: string };

/** What a question holds, in order: words, and the pictures between them. */
export type SeatPart = SeatPicture | string;

export function isPicture(part: SeatPart): part is SeatPicture {
  return typeof part !== "string";
}

export type SeatQuestion = {
  effort: SeatEffort;
  /** The JSON Schema the answer must match. Without it, the answer is text. */
  jsonSchema?: Record<string, unknown>;
  /** The gateway's id, such as `anthropic/claude-opus-5.6`. */
  model: string;
  prompt: readonly SeatPart[];
  signal?: AbortSignal;
  systemPrompt: string;
};

export type SeatAnswer = {
  text: string;
  /** Includes the client's own tokens. */
  usage: { input: number; output: number; reasoning?: number };
};

export class SeatLimitError extends Error {
  readonly resetsAt: number | undefined;

  constructor(resetsAt: number | undefined) {
    super(
      `its limit is used up${resetsAt ? ` until ${new Date(resetsAt).toISOString()}` : ", with no reset time"}`,
    );

    this.name = "SeatLimitError";
    this.resetsAt = resetsAt;
  }
}

/** Runs a maker's own client with nothing of this shell's environment but what it needs to start. */
export async function runClient({
  args,
  command,
  cwd,
  env,
  input = "",
  signal,
}: {
  args: string[];
  command: string;
  cwd: string;
  env: Record<string, string | undefined>;
  input?: string;
  signal?: AbortSignal;
}) {
  const child = spawn(command, args, {
    cwd,
    env: {
      LANG: "en_US.UTF-8",
      NODE_ENV: process.env.NODE_ENV,
      PATH: process.env.PATH,
      USER: process.env.USER,
      ...env,
    },
    signal,
    stdio: ["pipe", "pipe", "pipe"],
  });

  const output: Buffer[] = [];
  const errors: Buffer[] = [];
  child.stdout.on("data", (chunk: Buffer) => output.push(chunk));
  child.stderr.on("data", (chunk: Buffer) => errors.push(chunk));

  const done = new Promise<number | null>((resolve, reject) => {
    child.once("error", (error: NodeJS.ErrnoException) =>
      reject(error.code === "ENOENT" ? new Error(`\`${command}\` isn't installed here`) : error),
    );

    child.once("close", resolve);
  });

  child.stdin.on("error", () => null);
  child.stdin.end(input);

  return {
    code: await done,
    stderr: Buffer.concat(errors).toString().trim(),
    stdout: Buffer.concat(output).toString().trim(),
  };
}

/** A new folder for each question, so nothing carries over from another one or from a checkout. */
export async function inEmptyFolder<T>(work: (folder: string) => Promise<T>): Promise<T> {
  const folder = await fs.mkdtemp(path.join(await fs.realpath(os.tmpdir()), "eval-seat-"));

  try {
    return await work(folder);
  } finally {
    await fs.rm(folder, { force: true, recursive: true });
  }
}

/** Both clients print one JSON event a line. */
export function parseEvents(stdout: string): unknown[] {
  return stdout
    .split("\n")
    .filter(Boolean)
    .map((line): unknown => JSON.parse(line));
}
