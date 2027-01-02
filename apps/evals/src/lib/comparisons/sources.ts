import { type TaskId } from "@zoonk/ai/provider-options";
import { sha256 } from "@zoonk/utils/sha256";
import z from "zod";
import {
  type Projection,
  getCallsCost,
  getRunCost,
  priceAtEvalTier,
  priceAtProductionTier,
} from "../cost";
import { isProductionWait, outputWait } from "../eval-tier";
import { evalImageDigest, readEvalImage } from "../image-files";
import { DEFAULT_REASONING, getModelById } from "../models";
import { loadModelOutputs } from "../output-loader";
import { PRICES } from "../prices";
import { runsOnSeat } from "../seats/seat-route";
import { type OutputEntry, type RegisteredTask, SEAT_TIER } from "../types";
import { hashJson } from "./identity";
import { type Comparison, type Variant, identifier, type runSchema, side } from "./schemas";
import { loadComparison } from "./storage";

export function resolveModel(modelId: string) {
  const model = getModelById(modelId);

  if (!model || !["generation", "image", "realtime"].includes(model.kind)) {
    throw new Error(`Unknown generation variant ${modelId}`);
  }

  return model;
}

export function variantFor({
  entry,
  generation,
  modelId,
}: {
  entry: OutputEntry;
  generation: NonNullable<OutputEntry["generation"]>;
  modelId: string;
}) {
  return {
    ...variantSettings({ generation, modelId }),
    systemPromptHash: entry.initialPromptHashes?.system ?? sha256(entry.systemPrompt),
  };
}

export function requestedVariant({
  model,
  sourceHash,
}: {
  model: ReturnType<typeof resolveModel>;
  sourceHash: string;
}): Variant {
  return {
    ...variantSettings({
      generation: {
        inherited: model.kind === "generation" && !model.reasoning,
        model: model.gatewayModelId,
        reasoning: model.reasoning ?? DEFAULT_REASONING,
        sourceHash,
      },
      modelId: model.id,
    }),
    systemPromptHash: null,
  };
}

function variantSettings({
  generation,
  modelId,
}: {
  generation: NonNullable<OutputEntry["generation"]>;
  modelId: string;
}) {
  // Freeze the task's rule before generation. Its actual level can differ by document.
  const reasoning = generation.inherited ? "task-default" : generation.reasoning;

  return {
    model: modelId,
    pipeline: [generation.model],
    reasoning,
    settingsHash: hashJson({
      model: generation.model,
      reasoning,
      sourceHash: generation.sourceHash,
    }),
  };
}

type Artifact = { runId: string; inputHash: string } & (
  | { slot: NonNullable<z.infer<typeof runSchema>["challenger"]>; output: string | Buffer }
  | { costUsd: number; message?: string; reason: string }
);

/**
 * What each saved run costs at the eval's tier and at production's, so a forecast prices a latency
 * sample's runs apart from the rest. `eval` is null when the run's eval-tier price is unknown.
 */
export type ForecastCosts = { eval: number | null; production: number; testCaseId: string }[];

type Source = {
  model: ReturnType<typeof resolveModel>;
  variant: Variant | null;
  artifacts: Artifact[];
  forecastCosts: ForecastCosts;
};

type Slot = NonNullable<Comparison["manifest"]["runsCompared"][number]["incumbent"]>;

/**
 * A slot sealed before slots recorded their wait kept only what it cost then, at the tier evals ran
 * at. Its saved output still has its calls, so a new comparison prices and times it from those;
 * without one, its wait is unknown.
 */
async function legacySlotRefresher({
  model,
  taskId,
}: {
  model: ReturnType<typeof resolveModel>;
  taskId: TaskId;
}): Promise<(slot: Slot) => Slot> {
  const saved = await loadModelOutputs(taskId, model.id);

  const byHash = new Map(
    (saved?.outputs ?? []).map((entry) => [
      model.kind === "image" ? evalImageDigest(imagePathFor(entry.output)) : sha256(entry.output),
      entry,
    ]),
  );

  return (slot) => {
    if (slot.wait) {
      return slot;
    }

    const entry = byHash.get(slot.hash);

    if (!entry) {
      return { ...slot, wait: { provesMeet: false, provesMiss: false, tier: "unrecorded" } };
    }

    const gatewayModelId = entry.generation?.model ?? model.gatewayModelId;

    return {
      ...slot,
      costUsd: getRunCost({
        model: { gatewayModelId },
        prices: PRICES,
        projection: model.kind === "generation" ? priceAtProductionTier(taskId) : undefined,
        run: entry,
      }),
      wait: outputWait({ modelId: gatewayModelId, output: entry, taskId }),
    };
  };
}

function savedForecastCosts({
  model,
  runs,
  taskId,
}: {
  model: ReturnType<typeof resolveModel>;
  runs: OutputEntry[];
  taskId: TaskId;
}): ForecastCosts {
  const price = (run: OutputEntry, projection: Projection) =>
    getRunCost({
      model: { gatewayModelId: run.generation?.model ?? model.gatewayModelId },
      prices: PRICES,
      projection: model.kind === "generation" ? projection : undefined,
      run,
    }) + getCallsCost({ calls: run.extraCalls ?? [], prices: PRICES });

  return runs.map((run) => ({
    eval: price(
      run,
      priceAtEvalTier({
        modelId: run.generation?.model ?? model.gatewayModelId,
        reasoning: run.generation?.reasoning,
      }),
    ),
    production: price(run, priceAtProductionTier(taskId)),
    testCaseId: run.testCaseId,
  }));
}

/**
 * What a sealed slot paid is what the next run pays, unless it sampled the wait or a subscription
 * answers only one of them.
 */
export function slotForecastCosts({
  modelId,
  sealed,
}: {
  modelId: string;
  sealed: { runId: string; slot: Slot }[];
}): ForecastCosts {
  return sealed.map(({ runId, slot }) => {
    const isFree = runsOnSeat({ modelId, reasoning: slot.reasoning });
    const wasFree = slot.wait?.tier === SEAT_TIER;
    const isSample = slot.wait && isProductionWait(slot.wait);
    const paid = isSample || isFree !== wasFree ? undefined : slot.spentUsd;

    return { eval: paid ?? (isFree ? 0 : null), production: slot.costUsd, testCaseId: runId };
  });
}

async function sealedSource(taskId: TaskId, spec: string): Promise<Source> {
  const [, comparisonId, role] = spec.split(":");
  const subject = side.parse(role);
  const comparison = await loadComparison(taskId, identifier.parse(comparisonId));
  const variant = comparison.manifest.variants[subject];

  if (!variant) {
    throw new Error("No such variant in the sealed comparison.");
  }

  if (!comparison.manifest.provenanceVersion) {
    throw new Error(
      "This sealed comparison predates generation provenance and can only be replayed.",
    );
  }

  const cases = new Map(comparison.manifest.cases.map((tc) => [tc.id, hashJson(tc.input)]));
  const model = resolveModel(variant.model);
  const refresh = await legacySlotRefresher({ model, taskId });

  const artifacts = comparison.manifest.runsCompared.flatMap((run): Artifact[] => {
    const inputHash = cases.get(run.caseId);

    if (!inputHash) {
      throw new Error("Missing sealed case.");
    }

    const identity = { inputHash, runId: `${run.caseId}-${run.run}` };
    const sealed = run[subject];
    const slot = sealed && refresh(sealed);
    const output = slot && comparison.outputs[slot.hash];

    const failures = run.failures
      .filter((failure) => failure.side === subject)
      .map(({ costUsd, message, reason }) => ({ ...identity, costUsd, message, reason }));

    return slot && output !== null && output !== undefined
      ? [{ ...identity, output, slot }, ...failures]
      : failures;
  });

  return {
    artifacts,
    forecastCosts: slotForecastCosts({
      modelId: model.gatewayModelId,
      sealed: artifacts.flatMap((entry) => ("slot" in entry ? [entry] : [])),
    }),
    model,
    variant,
  };
}

const imagePathSchema = z.object({ imagePath: z.string() });
const imagePathFor = (output: string) => imagePathSchema.parse(JSON.parse(output)).imagePath;

export function promptHashFor(entry: OutputEntry) {
  return entry.initialPromptHashes?.user ?? sha256(entry.userPrompt);
}

export async function readRunOutput(output: string, image: boolean) {
  return image ? Buffer.from(await readEvalImage(imagePathFor(output))) : output;
}

async function savedImage(output: string): Promise<{ output: Buffer } | { reason: string }> {
  const imagePath = imagePathFor(output);
  const digest = evalImageDigest(imagePath);

  if (!digest) {
    return { reason: "Saved image has no digest from its generation." };
  }

  try {
    const bytes = Buffer.from(await readEvalImage(imagePath));

    return sha256(bytes) === digest
      ? { output: bytes }
      : { reason: "Saved image no longer matches its generation digest." };
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) {
      throw error;
    }

    return { reason: "Saved image file is missing." };
  }
}

async function savedArtifact({
  costUsd,
  entry,
  gatewayModelId,
  image,
  inputHash,
  taskId,
  variant,
}: {
  costUsd: number;
  entry: OutputEntry;
  gatewayModelId: string;
  image: boolean;
  inputHash: string;
  taskId: TaskId;
  variant: ReturnType<typeof variantFor>;
}): Promise<Artifact> {
  const identity = { inputHash, runId: entry.testCaseId };
  const captured = image ? await savedImage(entry.output) : { output: entry.output };

  if ("reason" in captured) {
    return { ...identity, costUsd, reason: captured.reason };
  }

  return {
    ...identity,
    output: captured.output,
    slot: {
      costUsd,
      durationMs: entry.duration,
      hash: sha256(captured.output),
      ...(image ? { mediaType: "image/webp" as const } : {}),
      reasoning: entry.generation?.reasoning,
      systemPromptHash: variant.systemPromptHash,
      userPromptHash: promptHashFor(entry),
      wait: outputWait({ modelId: gatewayModelId, output: entry, taskId }),
    },
  };
}

/**
 * A bare model id takes its saved outputs for the compared runs (`runIds`), as long as one version of
 * the task made them all: each case renders its own system prompt, so that alone never differs.
 */
export async function source(
  taskId: RegisteredTask["id"],
  spec: string,
  runIds?: ReadonlySet<string>,
): Promise<Source> {
  if (spec.startsWith("sealed:")) {
    return sealedSource(taskId, spec);
  }

  const [id, suffix] = spec.split("@");
  const model = resolveModel(id ?? "");
  const data = await loadModelOutputs(taskId, model.id);

  if (data && (data.taskId !== taskId || data.modelId !== model.id)) {
    throw new Error("Saved output file does not belong to the requested task and model.");
  }

  const saved = data?.outputs ?? [];
  const current = suffix === "current" || (!suffix && saved.length === 0);

  if (current) {
    return {
      artifacts: [],
      forecastCosts: savedForecastCosts({ model, runs: saved, taskId }),
      model,
      variant: null,
    };
  }

  const outputs = saved.flatMap((entry) => {
    const compared = suffix || !runIds || runIds.has(entry.testCaseId);

    if (!compared || !entry.generation?.sourceHash || !entry.caseInputHash) {
      return [];
    }

    const variant = variantFor({ entry, generation: entry.generation, modelId: model.id });

    return [
      {
        entry,
        gatewayModelId: entry.generation.model,
        inputHash: entry.caseInputHash,
        key: hashJson(variant),
        variant,
      },
    ];
  });

  if (outputs.length === 0) {
    throw new Error(
      `No saved outputs have generation provenance. Select ${model.id}@current to generate.`,
    );
  }

  const variants = new Map(outputs.map(({ key, variant }) => [key, variant]));

  const prefixes = suffix?.split("+") ?? [];

  const matches = [...variants].filter(
    ([key]) => !suffix || prefixes.some((prefix) => key.startsWith(prefix)),
  );

  if (
    prefixes.some((prefix) => matches.filter(([key]) => key.startsWith(prefix)).length !== 1) ||
    new Set(matches.map(([, found]) => hashJson({ ...found, systemPromptHash: "" }))).size !== 1
  ) {
    throw new Error(
      `Choose a model@variant-hash, or several joined by + that differ only in their rendered system prompt, from ${JSON.stringify(
        [...variants].map(([key, found]) => ({ key, systemPromptHash: found.systemPromptHash })),
      )}`,
    );
  }

  const selected = new Set(matches.map(([key]) => key));
  const first = matches[0]?.[1];

  if (!first) {
    throw new Error("No matching saved variant.");
  }

  const variant = {
    ...first,
    systemPromptHash:
      matches.length === 1
        ? first.systemPromptHash
        : hashJson(matches.map(([, found]) => found.systemPromptHash).toSorted()),
  };

  const candidates = outputs
    .filter(({ key }) => selected.has(key))
    .map((candidate) => ({
      ...candidate,
      costUsd: getRunCost({
        model: { gatewayModelId: candidate.gatewayModelId },
        prices: PRICES,
        projection: model.kind === "generation" ? priceAtProductionTier(taskId) : undefined,
        run: candidate.entry,
      }),
    }));

  const image = model.kind === "image";

  const artifacts = await Promise.all(
    candidates.map(({ costUsd, entry, gatewayModelId, inputHash, variant: produced }) =>
      savedArtifact({
        costUsd,
        entry,
        gatewayModelId,
        image,
        inputHash,
        taskId,
        variant: produced,
      }),
    ),
  );

  return {
    artifacts,
    forecastCosts: savedForecastCosts({
      model,
      runs: candidates.map(({ entry }) => entry),
      taskId,
    }),
    model,
    variant,
  };
}
