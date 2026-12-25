import { readFile } from "node:fs/promises";
import path from "node:path";
import { JEV_MODEL_ID } from "@zoonk/ai/evaluate/evaluation-models";
import { DEFAULT_REASONING } from "./models";

const TASKS_DIR = path.resolve("src/tasks");
export const AI_TASKS_DIR = path.resolve("../../packages/ai/src/tasks");

const PROVIDER_OPTIONS = path.resolve("../../packages/ai/src/provider-options.ts");

/** Where an eval calls production: its `task.ts`, or the `generate.ts` a pipeline eval keeps apart. */
const ENTRY_FILES = ["task.ts", "generate.ts"];

export type ChainModel = { model: string; reasoning: string };
export type Chain = { aiTask: string; models: ChainModel[] };

/** A model as its code writes it: an id, and a reasoning level when it names its own. */
type NamedEntry = { model: string; reasoning?: string };

export const AI_TASK_IMPORT = /@zoonk\/ai\/tasks\/(?<aiTask>[\w/-]+)/gu;
const VALUE_IMPORT = /import \{(?<names>[^}]*)\} from "(?<specifier>\.{1,2}\/[^"]+)";/gu;
const MODEL_ENTRY = /\{[^{}]*\}|"[^"]+"/gu;
const MODEL_ID = /"(?<id>[\w-]+\/[\w.-]+)"/u;

const readSource = (file: string) => readFile(file, "utf8").catch(() => "");

function readEntries(list: string): NamedEntry[] {
  return [...list.matchAll(MODEL_ENTRY)].flatMap(([entry]) => {
    const model = MODEL_ID.exec(entry)?.groups?.id;
    const reasoning = /reasoning:\s*"(?<level>[^"]+)"/u.exec(entry)?.groups?.level;
    return model ? [{ model, ...(reasoning && { reasoning }) }] : [];
  });
}

/** The file's own modules a value comes from, by the name it's imported under. */
function readImports(file: string, source: string): { from: string; names: string[] }[] {
  return [...source.matchAll(VALUE_IMPORT)].flatMap(({ groups }) => {
    const names = (groups?.names ?? "")
      .split(",")
      .map((name) => name.trim())
      .filter((name) => name !== "" && !name.startsWith("type "));

    return names.length > 0
      ? [{ from: path.resolve(path.dirname(file), `${groups?.specifier ?? ""}.ts`), names }]
      : [];
  });
}

/** What a constant holds: a string, a list, one place of a list, or what another module exports. */
async function resolveConstant(file: string, name: string): Promise<NamedEntry[]> {
  const source = await readSource(file);

  const value = new RegExp(
    String.raw`\bconst ${name}\b[^=;]*=\s*(?<value>"[^"]*"|\[[\s\S]*?\]|\w+)`,
    "u",
  ).exec(source)?.groups?.value;

  if (value) {
    return /^["[]/u.test(value) ? readEntries(value) : resolveConstant(file, value);
  }

  const places = new RegExp(
    String.raw`\bconst \[(?<names>[^\]=]*\b${name}\b[^\]=]*)\]\s*=\s*(?<list>\w+)`,
    "u",
  ).exec(source)?.groups;

  if (places) {
    const index = (places.names ?? "").split(",").findIndex((place) => place.trim() === name);
    return (await resolveConstant(file, places.list ?? "")).slice(index, index + 1);
  }

  const imported = readImports(file, source).find(({ names }) => names.includes(name));
  return imported ? resolveConstant(imported.from, name) : [];
}

/** The first way the file hands a model over, by the name of the option that takes it. */
async function resolveOption(file: string, option: string): Promise<NamedEntry[]> {
  const source = await readSource(file);

  const values = source.matchAll(
    new RegExp(String.raw`\b${option}(?::| =)\s*(?<value>"[^"]*"|\[[^\]]*\]|\w+)`, "gu"),
  );

  for (const { groups } of values) {
    const value = groups?.value ?? "";

    // oxlint-disable-next-line no-await-in-loop -- The first one that holds a model wins.
    const found = /^["[]/u.test(value) ? readEntries(value) : await resolveConstant(file, value);

    if (found.length > 0) {
      return found;
    }
  }

  return [];
}

async function firstFound(reads: (() => Promise<NamedEntry[]>)[]): Promise<NamedEntry[]> {
  const [read, ...rest] = reads;
  const found = read ? await read() : [];
  return found.length > 0 || rest.length === 0 ? found : firstFound(rest);
}

/**
 * A task that decides through `evaluateQuestions` or `classify` runs its decision chain in
 * production (else Jev, then its fallback), even when it also keeps a text chain for evals.
 */
async function readDecisionChain(file: string): Promise<ChainModel[] | null> {
  const source = await readSource(file);

  if (!/\b(?:evaluateQuestions|classify)\(/u.test(source)) {
    return null;
  }

  const [main] = await firstFound([
    () => resolveConstant(file, "EVALUATION_MODEL"),
    () => resolveConstant(file, "DECISION_MODEL"),
    () => resolveConstant(file, "model"),
  ]);

  const [fallback] = await resolveOption(file, "fallbackModel");

  return [main?.model ?? JEV_MODEL_ID, ...(fallback ? [fallback.model] : [])].map((model) => ({
    model,
    reasoning: DEFAULT_REASONING,
  }));
}

/** A picture's task names only its main model: `runImageChain` adds the backups every picture shares. */
async function readImageFallbacks(file: string): Promise<NamedEntry[]> {
  return /\brunImageChain\(/u.test(await readSource(file))
    ? resolveConstant(PROVIDER_OPTIONS, "IMAGE_FALLBACK_MODELS")
    : [];
}

async function readReasoning(file: string): Promise<string | undefined> {
  const source = await readSource(file);
  const own = /const defaultReasoning\b[^=]*=\s*"(?<level>[^"]+)"/u.exec(source)?.groups?.level;

  const imported = readImports(file, source).find(({ names }) =>
    names.includes("defaultReasoning"),
  );

  return own ?? (imported && readReasoning(imported.from));
}

/** The level set by the module a task hands its whole `chain` to, such as `writeBrandPath`. */
async function readRunnerReasoning(file: string): Promise<string | undefined> {
  const imports = readImports(file, await readSource(file));
  const levels = await Promise.all(imports.map(({ from }) => readReasoning(from)));
  return levels.find((level) => level !== undefined);
}

/**
 * The models an AI task's file runs in production, in order, whatever its constants are called. A
 * fallback runs at the call's reasoning unless the chain gives it its own. Null when it names none.
 */
async function readFileChain(file: string): Promise<ChainModel[] | null> {
  const decisionChain = await readDecisionChain(file);

  if (decisionChain) {
    return decisionChain;
  }

  const whole = await resolveOption(file, "chain");

  const [main] = await firstFound([
    () => resolveConstant(file, "defaultModel"),
    () => resolveOption(file, "model"),
  ]);

  const fallbacks = await firstFound([
    () => resolveConstant(file, "fallbackModels"),
    () => resolveConstant(file, "defaultFallbackModels"),
    () => resolveOption(file, "fallbackModels"),
    () => readImageFallbacks(file),
  ]);

  const entries = whole.length > 0 ? whole : [...(main ? [main] : []), ...fallbacks];

  const level =
    (await readReasoning(file)) ??
    (whole.length > 0 ? await readRunnerReasoning(file) : undefined) ??
    DEFAULT_REASONING;

  const models = entries.filter(
    (entry, index) => entries.findIndex(({ model }) => model === entry.model) === index,
  );

  return models.length > 0
    ? models.map(({ model, reasoning = level }) => ({ model, reasoning }))
    : null;
}

export function readChain(aiTask: string): Promise<ChainModel[] | null> {
  return readFileChain(path.join(AI_TASKS_DIR, `${aiTask}.ts`));
}

/** A task that names no model at all leaves its calls to the modules it imports, as `skill-graph` does. */
async function readCalledChains(aiTask: string): Promise<Chain[]> {
  const file = path.join(AI_TASKS_DIR, `${aiTask}.ts`);
  const source = await readSource(file);

  if (/\bmodels?\b/iu.test(source)) {
    return [];
  }

  const chains = await Promise.all(
    readImports(file, source).map(async ({ from }) => {
      const models = await readFileChain(from);
      return models ? [{ aiTask: toAiTask(from), models }] : [];
    }),
  );

  return chains.flat();
}

function toAiTask(file: string): string {
  return path.relative(AI_TASKS_DIR, file).replace(/\.ts$/u, "");
}

/** The production chains behind an eval: those of the AI tasks its entry files import. */
export async function readChains(taskId: string): Promise<Chain[]> {
  const sources = await Promise.all(
    ENTRY_FILES.map((file) => readSource(path.join(TASKS_DIR, taskId, file))),
  );

  const aiTasks = [
    ...new Set(
      sources.flatMap((source) =>
        [...source.matchAll(AI_TASK_IMPORT)].map(({ groups }) => groups?.aiTask ?? ""),
      ),
    ),
  ];

  const chains = await Promise.all(
    aiTasks.map(async (aiTask) => {
      const models = await readChain(aiTask);
      return models ? [{ aiTask, models }] : [];
    }),
  );

  const own = chains.flat();

  return own.length > 0
    ? own
    : (await Promise.all(aiTasks.map((aiTask) => readCalledChains(aiTask)))).flat();
}
