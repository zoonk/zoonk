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

const loginHome = () => process.env.CODEX_HOME ?? path.join(os.homedir(), ".codex");

const catalogSchema = z.object({ models: z.array(z.looseObject({ slug: z.string() })) });

async function askLogin(args: string[]) {
  return inEmptyFolder((cwd) =>
    runClient({ args, command: "codex", cwd, env: { CODEX_HOME: loginHome(), HOME: cwd } }),
  );
}

/** What the plan offers. A login with an API key would bill OpenAI's API, so it's refused. */
async function readPlan() {
  const [login, catalog] = await Promise.all([
    askLogin(["login", "status"]),
    askLogin(["debug", "models"]),
  ]);

  const status = `${login.stdout}${login.stderr}`;

  if (!status.includes("ChatGPT")) {
    throw new Error(`this login isn't a ChatGPT plan: ${status}`);
  }

  return catalogSchema.parse(JSON.parse(catalog.stdout)).models;
}

let plan: ReturnType<typeof readPlan> | undefined;

/** The client's own entry for the model, asked as the API is: without tools, and not in its short format. */
async function plainEntry(slug: string) {
  const models = await (plan ??= readPlan());
  const model = models.find((entry) => entry.slug === slug);

  if (!model) {
    throw new Error(`the plan has no ${slug}`);
  }

  return {
    ...model,
    apply_patch_tool_type: null,
    experimental_supported_tools: [],
    multi_agent_version: null,
    shell_type: "disabled",
    supports_search_tool: false,
    tool_mode: null,
    use_responses_lite: false,
  };
}

/** TOML reads a JSON string as its own. */
const quote = (value: string) => JSON.stringify(value);

/**
 * The client puts the memories, `AGENTS.md`, skills and settings of its home folder in front of the
 * model whatever flags it gets. So a question gets a home of its own with these settings and a link
 * to the login, which the client follows when it renews it (codex-rs/login/src/auth/storage_file.rs).
 */
async function openHome({
  effort,
  folder,
  model,
  systemPrompt,
}: Pick<SeatQuestion, "effort" | "model" | "systemPrompt"> & { folder: string }) {
  const slug = model.replace(/^openai\//u, "");
  const home = path.join(folder, "home");
  const cwd = path.join(folder, "work");
  const models = path.join(folder, "models.json");
  const system = path.join(folder, "system.md");
  const [entry] = await Promise.all([plainEntry(slug), fs.mkdir(home), fs.mkdir(cwd)]);

  await Promise.all([
    fs.symlink(path.join(loginHome(), "auth.json"), path.join(home, "auth.json")),
    fs.writeFile(models, JSON.stringify({ models: [entry] })),
    fs.writeFile(system, systemPrompt),
    fs.writeFile(
      path.join(home, "config.toml"),
      `approval_policy = "never"
include_environment_context = false
include_permissions_instructions = false
model = ${quote(slug)}
model_catalog_json = ${quote(models)}
model_instructions_file = ${quote(system)}
model_reasoning_effort = ${quote(effort)}
model_verbosity = "medium"
sandbox_mode = "read-only"
web_search = "disabled"

[features]
apps = false
goals = false
image_generation = false
memories = false
multi_agent = false
plugins = false
shell_tool = false
unified_exec = false
view_image = false

[skills]
bundled = { enabled = false }
include_instructions = false

[tools]
experimental_request_user_input = { enabled = false }
`,
    ),
  ]);

  return { command: "codex", cwd, env: { CODEX_HOME: home, HOME: cwd } };
}

const PROBE = { effort: "low", prompt: "Hello", systemPrompt: "Answer the question." } as const;
const seenSchema = z.array(z.object({ content: z.array(z.object({ text: z.string() })) }));

/** The client prints what the model would see, so a version that adds anything of its own is caught. */
async function assertSeesOnlyTheQuestion(model: string): Promise<void> {
  const { stdout } = await inEmptyFolder(async (folder) =>
    runClient({
      args: ["debug", "prompt-input", PROBE.prompt],
      ...(await openHome({ ...PROBE, folder, model })),
    }),
  );

  const seen = seenSchema.safeParse(JSON.parse(stdout));
  const texts = seen.data?.flatMap((item) => item.content.map(({ text }) => text));

  if (texts?.join("\n") !== PROBE.prompt) {
    throw new Error("Codex adds text of its own to a question");
  }
}

const checked = new Map<string, Promise<void>>();

function checkOnce(model: string): Promise<void> {
  const check = checked.get(model) ?? assertSeesOnlyTheQuestion(model);
  checked.set(model, check);
  return check;
}

/**
 * "5:02 PM", or "Dec 28th, 2026 1:02 AM" on another day, in local time
 * (codex-rs/protocol/src/error.rs).
 */
function parseReset(message: string): number | undefined {
  const when = /again at (?<when>.+)\.$/u.exec(message)?.groups?.when;

  if (!when) {
    return undefined;
  }

  const day = when.includes(",") ? "" : `${new Date().toDateString()} `;
  const resetsAt = Date.parse(day + when.replace(/(?<=\d)(?:st|nd|rd|th),/u, ","));
  return Number.isNaN(resetsAt) ? undefined : resetsAt;
}

const eventSchema = z.object({
  error: z.object({ message: z.string() }).optional(),
  item: z.object({ text: z.string().optional(), type: z.string() }).optional(),
  message: z.string().optional(),
  type: z.string(),
  usage: z
    .object({
      input_tokens: z.number(),
      output_tokens: z.number(),
      reasoning_output_tokens: z.number(),
    })
    .optional(),
});

const ANSWER_ITEMS = new Set(["agent_message", "error", "reasoning"]);

function readAnswer({ stderr, stdout }: { stderr: string; stdout: string }): SeatAnswer {
  const events = parseEvents(stdout).map((event) => eventSchema.parse(event));
  const usage = events.find((event) => event.type === "turn.completed")?.usage;

  if (!usage) {
    const failure = events.findLast((event) => event.error ?? event.message);
    const reason = failure?.error?.message ?? failure?.message ?? stderr;

    throw reason.includes("hit your usage limit")
      ? new SeatLimitError(parseReset(reason))
      : new Error(reason);
  }

  const items = events.flatMap(({ item, type }) =>
    item && type === "item.completed" ? [item] : [],
  );

  const action = items.find((item) => !ANSWER_ITEMS.has(item.type));

  if (action) {
    throw new Error(`Codex used a tool instead of only answering (${action.type})`);
  }

  return {
    text: items.findLast((item) => item.type === "agent_message")?.text ?? "",
    usage: {
      input: usage.input_tokens,
      output: usage.output_tokens,
      reasoning: usage.reasoning_output_tokens,
    },
  };
}

/**
 * The client puts every picture before the words, each under "[Image #1]" and its file's name, so
 * that's what marks its place among them.
 */
function placePictures(prompt: readonly SeatPart[]) {
  const pictures = prompt.filter((part) => isPicture(part));

  const text = prompt
    .map((part) => (isPicture(part) ? `[Image #${pictures.indexOf(part) + 1}]\n` : part))
    .join("");

  return { pictures, text };
}

async function ask({ jsonSchema, prompt, signal, ...question }: SeatQuestion): Promise<SeatAnswer> {
  await checkOnce(question.model);

  return inEmptyFolder(async (folder) => {
    const schema = path.join(folder, "schema.json");
    const { pictures, text } = placePictures(prompt);

    const files = pictures.map(({ base64, mediaType }, index) => ({
      bytes: Buffer.from(base64, "base64"),
      path: path.join(folder, `${index + 1}.${mediaType.replace("image/", "")}`),
    }));

    const [session] = await Promise.all([
      openHome({ ...question, folder }),
      ...files.map((file) => fs.writeFile(file.path, file.bytes)),
      jsonSchema && fs.writeFile(schema, JSON.stringify(jsonSchema)),
    ]);

    const answer = await runClient({
      ...session,
      args: [
        "exec",
        "--ephemeral",
        "--json",
        "--skip-git-repo-check",
        ...(jsonSchema ? ["--output-schema", schema] : []),
        ...files.map((file) => `--image=${file.path}`),
        "-",
      ],
      input: text,
      signal,
    });

    return readAnswer(answer);
  });
}

let first: Promise<SeatAnswer> | undefined;

/**
 * Asks a GPT model on the login's ChatGPT plan (`CODEX_HOME` picks it). The first question goes
 * alone: clients don't take turns to renew a login that's due, and a second renewal can end it.
 */
export async function askCodexSeat(question: SeatQuestion): Promise<SeatAnswer> {
  if (first) {
    await Promise.allSettled([first]);
    return ask(question);
  }

  first = ask(question);
  return first;
}
