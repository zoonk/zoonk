import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import z from "zod";
import {
  type SeatAnswer,
  SeatLimitError,
  type SeatPart,
  type SeatQuestion,
  inEmptyFolder,
  isPicture,
  parseEvents,
  runClient,
} from "./seat-client";

const subscriptionFlags = ["--safe-mode", "--restricted", "--setting-sources", ""];

/**
 * The login lives in the real home, and the flags keep the rest of it, memories included, out. Beside
 * the question, a session still holds the account's email and what kind of machine this is.
 */
function runClaude(options: Omit<Parameters<typeof runClient>[0], "command" | "env">) {
  return runClient({
    ...options,
    command: "claude",
    env: {
      // An `@` in a question isn't a file to open.
      CLAUDE_CODE_DISABLE_ATTACHMENTS: "1",
      CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
      CLAUDE_CODE_DISABLE_CURRENT_DATE: "1",
      CLAUDE_CONFIG_DIR: process.env.CLAUDE_CONFIG_DIR,
      HOME: os.homedir(),
    },
  });
}

/** An administrator's settings and memories reach the model whatever the flags. */
async function assertNoPolicy(configDirectory: string): Promise<void> {
  const profile = "com.anthropic.claudecode.plist";

  const found = await Promise.all(
    [
      "/Library/Application Support/ClaudeCode",
      "/etc/claude-code",
      `/Library/Managed Preferences/${profile}`,
      `/Library/Managed Preferences/${os.userInfo().username}/${profile}`,
      `/Library/Preferences/${profile}`,
      path.join(os.homedir(), "Library", "Preferences", profile),
    ].map((file) =>
      fs.access(file).then(
        () => [file],
        () => [],
      ),
    ),
  );

  const remote = await fs
    .readFile(path.join(configDirectory, "remote-settings.json"), "utf8")
    .catch(() => "{}");

  // Channel servers need a session's opt-in (code.claude.com/docs/en/channels).
  const { channelsEnabled: _optIn, ...settings } = z
    .record(z.string(), z.unknown())
    .parse(JSON.parse(remote));

  const policies = [...found.flat(), ...Object.keys(settings)];

  if (policies.length > 0) {
    throw new Error(`Claude has managed settings that could change it: ${policies.join(", ")}`);
  }
}

/** A Console login would bill Anthropic's API, so only a subscription passes. Resolves to its email. */
async function checkLogin(): Promise<string> {
  const { code, stdout } = await inEmptyFolder((cwd) =>
    runClaude({ args: [...subscriptionFlags, "auth", "status"], cwd }),
  );

  const login = z
    .object({
      apiProvider: z.literal("firstParty"),
      authMethod: z.literal("claude.ai"),
      configDirectory: z.string().min(1),
      email: z.string().min(1),
      loggedIn: z.literal(true),
      subscriptionType: z.string().min(1),
    })
    .safeParse(code === 0 ? JSON.parse(stdout) : null);

  if (!login.success) {
    throw new Error("this login isn't a Claude subscription");
  }

  await assertNoPolicy(login.data.configDirectory);
  return login.data.email;
}

let account: ReturnType<typeof checkLogin> | undefined;

const eventSchema = z.looseObject({ type: z.string() });

function assertPlainSession({
  cliModel,
  cwd,
  events,
  hasSchema,
}: {
  cliModel: string;
  cwd: string;
  events: z.infer<typeof eventSchema>[];
  hasSchema: boolean;
}) {
  const init = z
    .object({
      apiKeySource: z.literal("none"),
      cwd: z.literal(cwd),
      mcp_servers: z.tuple([]),
      model: z.literal(cliModel),
      plugins: z.array(z.object({ path: z.literal("builtin") })),
      skills: z.tuple([]),
      tools: hasSchema ? z.tuple([z.literal("StructuredOutput")]) : z.tuple([]),
    })
    .safeParse(events.find((event) => event.type === "system" && event.subtype === "init"));

  if (!init.success || events.some((event) => String(event.subtype).startsWith("hook_"))) {
    throw new Error("Claude's client added tools, skills, plugins or hooks of its own");
  }
}

const limitSchema = z.object({
  rate_limit_info: z.object({
    resetsAt: z.number().positive().max(8.64e12).optional(),
    status: z.literal("rejected"),
  }),
  type: z.literal("rate_limit_event"),
});

const resultSchema = z.object({
  is_error: z.boolean(),
  modelUsage: z.record(z.string(), z.unknown()),
  result: z.string().default(""),
  structured_output: z.unknown().optional(),
  subtype: z.string(),
  usage: z.object({
    cache_creation_input_tokens: z.number().default(0),
    cache_read_input_tokens: z.number().default(0),
    input_tokens: z.number(),
    output_tokens: z.number(),
    output_tokens_details: z.object({ thinking_tokens: z.number() }).optional(),
  }),
});

function readAnswer({
  cliModel,
  events,
}: {
  cliModel: string;
  events: z.infer<typeof eventSchema>[];
}): SeatAnswer {
  const result = resultSchema.parse(events.find((event) => event.type === "result"));

  if (result.is_error) {
    const limit = events.map((event) => limitSchema.safeParse(event)).findLast((it) => it.success);
    const resetsAt = limit?.data?.rate_limit_info.resetsAt;

    throw limit
      ? new SeatLimitError(resetsAt && resetsAt * 1000)
      : new Error(result.result || result.subtype);
  }

  if (Object.keys(result.modelUsage).join(",") !== cliModel) {
    throw new Error("another model answered");
  }

  const { usage } = result;

  return {
    text:
      result.structured_output === undefined
        ? result.result
        : JSON.stringify(result.structured_output),
    usage: {
      input: usage.input_tokens + usage.cache_creation_input_tokens + usage.cache_read_input_tokens,
      output: usage.output_tokens,
      reasoning: usage.output_tokens_details?.thinking_tokens,
    },
  };
}

/** Only the client's streamed input takes a picture, in its place among the words. */
function toInput(prompt: readonly SeatPart[]): { args: string[]; input: string } {
  const words = prompt.filter((part) => typeof part === "string");

  if (words.length === prompt.length) {
    return { args: [], input: words.join("") };
  }

  const content = prompt.map((part) =>
    isPicture(part)
      ? { source: { data: part.base64, media_type: part.mediaType, type: "base64" }, type: "image" }
      : { text: part, type: "text" },
  );

  return {
    args: ["--input-format", "stream-json"],
    input: `${JSON.stringify({ message: { content, role: "user" }, type: "user" })}\n`,
  };
}

/** Asks Claude on the login's subscription (`CLAUDE_CONFIG_DIR` picks it). */
export async function askClaudeSeat({
  effort,
  jsonSchema,
  model,
  prompt,
  signal,
  systemPrompt,
}: SeatQuestion): Promise<SeatAnswer> {
  const email = await (account ??= checkLogin());

  return inEmptyFolder(async (cwd) => {
    const cliModel = model.replace(/^anthropic\//u, "").replaceAll(".", "-");

    const { args, input } = toInput(prompt);

    const { stderr, stdout } = await runClaude({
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
        "--effort",
        effort,
        "--system-prompt",
        systemPrompt,
        ...(jsonSchema ? ["--json-schema", JSON.stringify(jsonSchema)] : []),
        ...args,
        "--output-format",
        "stream-json",
        "--verbose",
      ],
      cwd,
      input,
      signal,
    });

    if (!stdout) {
      throw new Error(stderr);
    }

    const events = z.array(eventSchema).parse(parseEvents(stdout));
    assertPlainSession({ cliModel, cwd, events, hasSchema: Boolean(jsonSchema) });
    const answer = readAnswer({ cliModel, events });

    // Saved answers are committed to a public repository.
    if (answer.text.includes(email)) {
      throw new Error("its answer repeats the account's email");
    }

    return answer;
  });
}
