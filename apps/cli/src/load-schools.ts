import { spawn } from "node:child_process";
import { access } from "node:fs/promises";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import {
  type SendListStep,
  sendOfficialList,
} from "../../../packages/core/src/schools/official-schools/send-official-list.ts";
import { isJsonObject } from "../../../packages/utils/src/json.ts";
import { CliError, usageError } from "./errors.ts";
import { type ApiRequest, parseJson } from "./http.ts";

const PATH = "/staff/official-schools";
const CORE = fileURLToPath(new URL("../../../packages/core", import.meta.url));

export type LoadSchoolsCommand = {
  name: "loadSchools";
  apply: boolean;
  file: string;
  list: string;
  stagesFile?: string;
};

type Line = { number: string };
type SendRequest = (request: ApiRequest) => Promise<Record<string, unknown>>;

function isLine(value: unknown): value is Line {
  return isJsonObject(value) && typeof value.number === "string";
}

async function checkFile(path: string) {
  await access(path).catch(() => {
    throw usageError(`Can't read ${path}.`);
  });
}

/** Core reads the file in a process of its own: its CSV parser stays out of this one, which holds a login. */
async function* readLines({ file, list, stagesFile }: LoadSchoolsCommand): AsyncGenerator<Line> {
  const files = [file, ...(stagesFile ? [stagesFile] : [])].map((path) => resolve(path));
  await Promise.all(files.map((path) => checkFile(path)));

  const reader = spawn("pnpm", ["--silent", "run", "schools:read-official", list, ...files], {
    cwd: CORE,
    stdio: ["ignore", "pipe", "inherit"],
  });

  const ended = new Promise<number | null>((settle) => {
    reader.once("close", settle);
    reader.once("error", () => settle(null));
  });

  try {
    for await (const text of createInterface({ input: reader.stdout })) {
      const line = parseJson(text);

      if (!isLine(line)) {
        throw new CliError(`Couldn't read a school from ${file}. Nothing was removed.`);
      }

      yield line;
    }

    if ((await ended) !== 0) {
      throw new CliError(`Couldn't read ${file} to its end. Nothing was removed.`);
    }
  } finally {
    reader.kill();
  }
}

function numberIn(body: Record<string, unknown>, key: string): number {
  const value = body[key];

  if (typeof value !== "number") {
    throw new CliError(`Unexpected response from ${PATH}.`);
  }

  return value;
}

function stepsOver({
  command: { apply, list },
  send,
}: {
  command: LoadSchoolsCommand;
  send: SendRequest;
}): SendListStep<Line> {
  const post = (body: Record<string, unknown>) =>
    send({ body: { ...body, list }, method: "POST", path: PATH });

  return {
    finish: async (said) => ({
      removed: numberIn(await post({ ...said, step: "finish" }), "removed"),
    }),
    keep: async (said) => {
      const body = await post({ ...said, apply, step: "keep" });

      return {
        added: numberIn(body, "added"),
        changed: numberIn(body, "changed"),
        same: numberIn(body, "same"),
      };
    },
    start: async () => {
      const body = await post({ step: "start" });

      if (typeof body.startedAt !== "string") {
        throw new CliError(`Unexpected response from ${PATH}.`);
      }

      return { known: numberIn(body, "known"), startedAt: body.startedAt };
    },
  };
}

/** Sends a publisher's list to the API, and says what changed, or what would without `--apply`. */
export async function runLoadSchools({
  command,
  lines = readLines(command),
  log = (line) => process.stderr.write(`${line}\n`),
  send,
}: {
  command: LoadSchoolsCommand;
  lines?: AsyncIterable<Line>;
  log?: (line: string) => void;
  send: SendRequest;
}): Promise<Record<string, unknown>> {
  const result = await sendOfficialList({
    apply: command.apply,
    lines,
    onPart: (sent) => log(`${sent} schools ${command.apply ? "sent" : "compared"}`),
    send: stepsOver({ command, send }),
  });

  return { applied: command.apply, ...result };
}
