import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { setTimeout } from "node:timers/promises";
import z from "zod";

export type SeatEffort = "low" | "medium" | "high" | "xhigh" | "max";

export type SeatQuestion = {
  effort?: SeatEffort;
  /** The JSON Schema the answer must match. Without it, the answer is text. */
  jsonSchema?: Record<string, unknown>;
  /** The gateway's id, such as `anthropic/claude-opus-5.6`. */
  model: string;
  prompt: string;
  signal?: AbortSignal;
  systemPrompt: string;
};

export type SeatAnswer = {
  seatContext: { accountIdentity: "present"; managedSettings: string[] };
  structured: unknown;
  text: string;
  /** With the client's own tokens, about 900 beside a schema. */
  usage: { input: number; output: number };
};

/** How long a limited seat is worth waiting for, instead of failing the run. */
const LONGEST_WAIT_MS = 4 * 60 * 60 * 1000;

const WITHOUT_A_SEAT =
  "Sign in with `claude`, set CLAUDE_CONFIG_DIR to another login, or pay for Claude's API with --gateway (for a reader, --reader gateway:<model>).";

async function claude({
  args,
  cwd,
  input = "",
  signal,
}: {
  args: string[];
  cwd: string;
  input?: string;
  signal?: AbortSignal;
}) {
  const child = spawn("claude", args, {
    cwd,
    env: {
      CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
      CLAUDE_CONFIG_DIR: process.env.CLAUDE_CONFIG_DIR,
      HOME: os.homedir(),
      LANG: "en_US.UTF-8",
      NODE_ENV: process.env.NODE_ENV,
      PATH: process.env.PATH,
      USER: process.env.USER,
    },
    signal,
    stdio: ["pipe", "pipe", "pipe"],
  });

  const chunks: Buffer[] = [];
  child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
  const errors: Buffer[] = [];
  child.stderr.on("data", (chunk: Buffer) => errors.push(chunk));

  const done = new Promise<number | null>((resolve, reject) => {
    child.once("error", (error: NodeJS.ErrnoException) =>
      reject(
        error.code === "ENOENT"
          ? new Error(`Claude's client isn't installed here. ${WITHOUT_A_SEAT}`)
          : error,
      ),
    );

    child.once("close", resolve);
  });

  child.stdin.on("error", () => null);

  child.stdin.end(input);
  const code = await done;
  const stdout = Buffer.concat(chunks).toString();

  if (code !== 0 && !stdout.trim()) {
    throw new Error(
      `Claude subscription client exited ${code}: ${Buffer.concat(errors).toString().trim()}`,
    );
  }

  return { code, stdout };
}

const subscriptionFlags = ["--safe-mode", "--restricted", "--setting-sources", ""];

async function qualifySubscription(cwd: string) {
  const { code, stdout } = await claude({ args: [...subscriptionFlags, "auth", "status"], cwd });

  const status = z
    .object({
      apiProvider: z.literal("firstParty"),
      authMethod: z.literal("claude.ai"),
      configDirectory: z.string().min(1),
      loggedIn: z.literal(true),
      subscriptionType: z.string().min(1),
    })
    .safeParse(JSON.parse(stdout));

  if (code !== 0 || !status.success) {
    throw new Error(`This login isn't a Claude subscription. ${WITHOUT_A_SEAT}`);
  }

  return status.data.configDirectory;
}

async function absentOnMissing<T>(read: Promise<T>) {
  try {
    return await read;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return null;
    }

    throw error;
  }
}

function policyKeys(policy: string | null) {
  if (policy === null) {
    return [];
  }

  try {
    return Object.keys(z.record(z.string(), z.unknown()).parse(JSON.parse(policy)));
  } catch {
    throw new Error("Could not inspect Claude managed settings.");
  }
}

async function managedSettingsKeys(configDirectory: string) {
  const mac = process.platform === "darwin";

  if (!mac && process.platform !== "linux") {
    throw new Error("Managed settings cannot be checked on this platform.");
  }

  const policyDir = mac ? "/Library/Application Support/ClaudeCode" : "/etc/claude-code";
  const dropIns = path.join(policyDir, "managed-settings.d");
  const domain = "com.anthropic.claudecode.plist";

  const [files, managedMcp, ...policyProfiles] = await Promise.all([
    absentOnMissing(fs.readdir(dropIns)),
    absentOnMissing(fs.lstat(path.join(policyDir, "managed-mcp.json"))),
    ...(mac
      ? [
          `/Library/Managed Preferences/${domain}`,
          `/Library/Managed Preferences/${os.userInfo().username}/${domain}`,
          `/Library/Preferences/${domain}`,
          path.join(os.homedir(), "Library", "Preferences", domain),
        ].map((file) => absentOnMissing(fs.lstat(file)))
      : []),
  ]);

  if (policyProfiles.some(Boolean)) {
    throw new Error("Claude has an OS policy profile whose settings could not be qualified.");
  }

  if (managedMcp) {
    throw new Error("Claude has a managed MCP configuration.");
  }

  const policies = await Promise.all(
    [
      path.join(configDirectory, "remote-settings.json"),
      path.join(policyDir, "managed-settings.json"),
      ...(files ?? [])
        .filter((file) => !file.startsWith(".") && file.endsWith(".json"))
        .map((file) => path.join(dropIns, file)),
    ].map((file) => absentOnMissing(fs.readFile(file, "utf8"))),
  );

  const keys = [...new Set(policies.flatMap((policy) => policyKeys(policy)))].toSorted();

  // Channel servers require a session opt-in. https://code.claude.com/docs/en/channels
  const unqualified = keys.filter((key) => key !== "channelsEnabled");

  if (unqualified.length > 0) {
    throw new Error(`Claude managed settings could change the answer: ${unqualified.join(", ")}.`);
  }

  return keys;
}

class SeatLimitError extends Error {
  readonly resetsAt: number | undefined;

  constructor(resetsAt: number | undefined) {
    super(
      `Seat limited${resetsAt ? ` until ${new Date(resetsAt).toISOString()}` : ", with no reset time"}. ${WITHOUT_A_SEAT}`,
    );

    this.name = "SeatLimitError";
    this.resetsAt = resetsAt;
  }
}

type SeatEvent = { [key: string]: unknown; type: string };

function parseEvents(stdout: string): SeatEvent[] {
  return z.array(z.looseObject({ type: z.string() })).parse(
    stdout
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as unknown),
  );
}

/** Nothing but the model and the answer's schema: no tool, server, skill, plugin or hook. */
function assertPlainSession({
  cliModel,
  cwd,
  events,
  structured,
}: {
  cliModel: string;
  cwd: string;
  events: SeatEvent[];
  structured: boolean;
}) {
  const init = z
    .object({
      apiKeySource: z.literal("none"),
      cwd: z.literal(cwd),
      mcp_servers: z.tuple([]),
      model: z.literal(cliModel),
      plugins: z.array(z.object({ path: z.literal("builtin") })),
      skills: z.tuple([]),
      tools: structured ? z.tuple([z.literal("StructuredOutput")]) : z.tuple([]),
    })
    .safeParse(events.find((event) => event.type === "system" && event.subtype === "init"));

  if (!init.success || events.some((event) => String(event.subtype).startsWith("hook_"))) {
    throw new Error(
      "Seat initialization failed the model, authentication, tools, MCP, skills, plugins or hooks check.",
    );
  }
}

function findLimit(events: SeatEvent[]) {
  return events
    .filter((event) => event.type === "rate_limit_event")
    .map((event) =>
      z
        .object({
          resetsAt: z.number().positive().max(8.64e12).optional(),
          status: z.literal("rejected"),
        })
        .safeParse(event.rate_limit_info),
    )
    .findLast((limit) => limit.success)?.data;
}

const resultSchema = z.object({
  is_error: z.boolean(),
  modelUsage: z.record(z.string(), z.unknown()),
  result: z.string().optional(),
  structured_output: z.unknown().optional(),
  subtype: z.string(),
  usage: z.object({
    cache_creation_input_tokens: z.number().default(0),
    cache_read_input_tokens: z.number().default(0),
    input_tokens: z.number(),
    output_tokens: z.number(),
  }),
});

function readResult({
  cliModel,
  code,
  events,
}: {
  cliModel: string;
  code: number | null;
  events: SeatEvent[];
}) {
  const result = resultSchema.parse(events.find((event) => event.type === "result"));

  if (result.is_error || code !== 0) {
    const limit = findLimit(events);

    if (limit) {
      throw new SeatLimitError(limit.resetsAt && limit.resetsAt * 1000);
    }

    throw new Error(`Claude's seat failed (${result.subtype}, exit ${code}).`);
  }

  if (Object.keys(result.modelUsage).join(",") !== cliModel) {
    throw new Error("Seat response used a different model.");
  }

  return result;
}

async function askOnce({
  effort,
  jsonSchema,
  model,
  prompt,
  signal,
  systemPrompt,
}: SeatQuestion): Promise<SeatAnswer> {
  const cwd = await fs.mkdtemp(path.join(await fs.realpath(os.tmpdir()), "eval-seat-"));

  try {
    const configDirectory = await qualifySubscription(cwd);
    const policyBefore = await managedSettingsKeys(configDirectory);
    const cliModel = model.replace(/^anthropic\//u, "").replaceAll(".", "-");

    const { code, stdout } = await claude({
      args: [
        "-p",
        ...subscriptionFlags,
        "--disable-slash-commands",
        "--include-hook-events",
        // The client checks the answer against --json-schema and asks again when it misses.
        "--max-turns",
        jsonSchema ? "4" : "1",
        "--no-chrome",
        "--no-session-persistence",
        "--strict-mcp-config",
        "--tools",
        "",
        "--model",
        cliModel,
        ...(effort ? ["--effort", effort] : []),
        "--system-prompt",
        systemPrompt,
        ...(jsonSchema ? ["--json-schema", JSON.stringify(jsonSchema)] : []),
        "--output-format",
        "stream-json",
        "--verbose",
      ],
      cwd,
      input: prompt,
      signal,
    });

    const policyAfter = await managedSettingsKeys(configDirectory);
    const events = parseEvents(stdout);
    assertPlainSession({ cliModel, cwd, events, structured: Boolean(jsonSchema) });
    const result = readResult({ cliModel, code, events });

    return {
      seatContext: {
        accountIdentity: "present",
        managedSettings: [...new Set([...policyBefore, ...policyAfter])].toSorted(),
      },
      structured: result.structured_output,
      text: result.result ?? "",
      usage: {
        input:
          result.usage.input_tokens +
          result.usage.cache_creation_input_tokens +
          result.usage.cache_read_input_tokens,
        output: result.usage.output_tokens,
      },
    };
  } finally {
    await fs.rm(cwd, { force: true, recursive: true });
  }
}

/**
 * Asks Claude on the login's subscription (`CLAUDE_CONFIG_DIR` picks it), in a session with nothing
 * but the prompt: our own evaluation work, which costs no API money. Never for a call the app makes,
 * which needs an API key (code.claude.com/docs/en/legal-and-compliance). A limited seat is waited
 * for when it resets within four hours.
 */
export async function askClaudeSeat(question: SeatQuestion): Promise<SeatAnswer> {
  try {
    return await askOnce(question);
  } catch (error) {
    if (!(error instanceof SeatLimitError) || !error.resetsAt) {
      throw error;
    }

    const waitMs = error.resetsAt - Date.now();

    if (waitMs <= 0 || waitMs > LONGEST_WAIT_MS) {
      throw error;
    }

    process.stderr.write(
      `${question.model} on the seat: waiting for the subscription's reset at ${new Date(error.resetsAt).toISOString()}.\n`,
    );

    await setTimeout(waitMs, undefined, { signal: question.signal });
    return askOnce(question);
  }
}
