import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { EVAL_MODELS } from "@/lib/models";
import { isAtMostSlight, isNewerModel } from "@/lib/newer-model";
import { GATEWAY_PRICES } from "@zoonk/ai/pricing/call-cost";

const ROOT = path.resolve("../..");
const PRODUCTION_DIRS = ["packages/ai/src", "packages/core/src", "apps/api/src", "apps/main/src"];
/** Tests, price lists and the decision models' size limits name models without running them. */
const NOT_PRODUCTION = /\.test\.|_test-utils|\/pricing\/|evaluation-models\.ts$/u;
const COMMENT = /\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/.*$/gmu;
const QUOTED_MODEL = /"(?<id>[\w-]+\/[\w.-]+)"/gu;
const RELATIVE_IMPORT = /from "(?<specifier>\.{1,2}\/[^"]+)"/gu;

const AI_TASK_IMPORT = /@zoonk\/ai\/tasks\/(?<aiTask>[\w/-]+)/gu;

export type NamedModel = { file: string; model: string; newer: string[] };

function costsAtMostSlightlyMore({ model, rival }: { model: string; rival: string }): boolean {
  const price = GATEWAY_PRICES.models[model];
  const rivalPrice = GATEWAY_PRICES.models[rival];

  return (["input", "output"] as const).every((side) => {
    const cost = price?.[side] ?? Infinity;
    const rivalCost = rivalPrice?.[side] ?? 0;
    return isAtMostSlight(cost - rivalCost, rivalCost);
  });
}

/** A model's name without its version: every Opus is one line, whatever its number. */
function lineOf(model: string): string {
  return model
    .split("-")
    .filter((word) => !/\d/u.test(word))
    .join("-");
}

/**
 * Sonnet 5.6 follows Sonnet 5.5, never Opus 5.5. A line with no earlier model of its own, as each
 * Gemini 4 element is, may follow any of its maker's.
 */
function canFollow({ model, older }: { model: string; older: string }): boolean {
  const line = lineOf(model);

  return (
    line === lineOf(older) ||
    !EVAL_MODELS.some(
      (entry) => lineOf(entry.gatewayModelId) === line && isNewerModel(model, entry.gatewayModelId),
    )
  );
}

/** The maker's later models an eval can run, at list prices no more than slightly above this one's. */
function findNewerModels(model: string): string[] {
  const { kind } = EVAL_MODELS.find((entry) => entry.gatewayModelId === model) ?? {};

  const newer = EVAL_MODELS.filter(
    (entry) =>
      entry.kind === kind &&
      !entry.retired &&
      isNewerModel(entry.gatewayModelId, model) &&
      canFollow({ model: entry.gatewayModelId, older: model }) &&
      costsAtMostSlightlyMore({ model: entry.gatewayModelId, rival: model }),
  );

  return [...new Set(newer.map((entry) => entry.gatewayModelId))];
}

/**
 * Every production file that names a model with a newer one from its maker, read from the file's
 * text whatever its constants are called: chains sit in `WRITER_MODELS`, in reviewer lists and in
 * core, not only in a task's `defaultModel`.
 */
export async function findNamedModels(): Promise<NamedModel[]> {
  const files = await Promise.all(
    PRODUCTION_DIRS.map(async (dir) => {
      const names = await readdir(path.join(ROOT, dir), { recursive: true });
      return names.map((name) => path.join(dir, name));
    }),
  );

  const named = await Promise.all(
    files
      .flat()
      .filter((file) => /\.tsx?$/u.test(file) && !NOT_PRODUCTION.test(file))
      .map(async (file) => {
        const source = await readFile(path.join(ROOT, file), "utf8");
        const code = source.replaceAll(COMMENT, "");
        const models = [...code.matchAll(QUOTED_MODEL)].map((match) => match.groups?.id ?? "");

        return [...new Set(models)].map((model) => ({
          file,
          model,
          newer: findNewerModels(model),
        }));
      }),
  );

  return named
    .flat()
    .filter(({ newer }) => newer.length > 0)
    .toSorted((a, b) => a.file.localeCompare(b.file));
}

/** The files an eval takes its models from: the AI tasks its folder imports, and those beside them. */
export async function readModelFiles(taskId: string): Promise<Set<string>> {
  const folder = path.resolve("src/tasks", taskId);
  const names = await readdir(folder, { recursive: true });

  const sources = await Promise.all(
    names
      .filter((name) => name.endsWith(".ts"))
      .map((name) => readFile(path.join(folder, name), "utf8")),
  );

  const own = sources.flatMap((source) =>
    [...source.matchAll(AI_TASK_IMPORT)].map(
      ({ groups }) => `packages/ai/src/tasks/${groups?.aiTask ?? ""}.ts`,
    ),
  );

  const beside = await Promise.all(
    [...new Set(own)].map(async (file) => {
      const source = await readFile(path.join(ROOT, file), "utf8").catch(() => "");

      return [...source.matchAll(RELATIVE_IMPORT)].map(({ groups }) =>
        path.join(path.dirname(file), `${groups?.specifier ?? ""}.ts`),
      );
    }),
  );

  return new Set([...own, ...beside.flat()]);
}
