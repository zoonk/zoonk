import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { GATEWAY_PRICES } from "@zoonk/ai/pricing/call-cost";
import { sha256 } from "@zoonk/utils/sha256";
import z from "zod";
import { getTestCaseLanguage } from "../case-languages";
import { settleWithConcurrency } from "../concurrency";
import { getRunCost, priceAtProductionTier } from "../cost";
import { LATENCY_SAMPLE, outputWait, runAtProductionTier } from "../eval-tier";
import { captureEvalImages } from "../image-files";
import { assertTakesNewRuns, supportsModel } from "../models";
import { GENERATION_CONCURRENCY, generateComparisonRun } from "../output-generator";
import { isPricedFromOutputs, recordCalls } from "../spend-meter";
import { assertPromptsCurrent } from "../stale-prompts";
import { getTestCaseRunId, getTestCaseRunIds, pricingRuns } from "../test-case-runs";
import { type RegisteredTask } from "../types";
import { assertControlLanguages } from "./controls";
import { confirmForecast, forecastKeySolves, forecastReads } from "./forecast";
import { generationSourceHash } from "./generation-source";
import { hashJson } from "./identity";
import { buildPackets } from "./packets";
import readerProtocol from "./protocols/reader.md";
import verifierProtocol from "./protocols/verifier.md";
import { assertReaderPlan, freezeReaders } from "./reader-selection";
import {
  type Reader,
  type Variant,
  controlsSchema,
  digest,
  identifier,
  manifestSchema,
  runSchema,
  selectionSchema,
  variantSchema,
} from "./schemas";
import {
  type ForecastCosts,
  promptHashFor,
  readRunOutput,
  requestedVariant,
  resolveModel,
  slotForecastCosts,
  source,
  variantFor,
} from "./sources";
import { directory, readBlob, readOptional, readOutputs, writeBytes, writeRecord } from "./storage";

const plannedSelection = selectionSchema.extend({
  challengerModel: z.string(),
  variants: z.object({ challenger: variantSchema.nullable(), incumbent: variantSchema.nullable() }),
});

const frozenSchema = plannedSelection.extend({
  generate: z.boolean(),
  generationSource: digest.optional(),
  provenanceVersion: z.literal(1).optional(),
  slots: z.array(runSchema),
});
export type PrepareOptions = {
  task: RegisteredTask;
  id: string;
  challenger: string;
  incumbent?: string;
  caseIds: string[];
  runs: number;
  bank: string;
  readers: Reader[];
  limit: number;
  confirm: boolean;
  generate: boolean;
  question: string;
  stopAfterFreeze: boolean;
  reserve?: string;
  reserveCap?: number;
  sealOnly?: boolean;
};
export async function prepare(options: PrepareOptions) {
  const dir = directory(options.task.id, options.id);
  const existing = await readOptional(path.join(dir, "manifest.json"), manifestSchema);

  if (existing) {
    return existing;
  }

  const file = path.join(dir, "selection.json");
  const saved = await readOptional(file, frozenSchema);
  const frozen = saved ?? (await freeze(options));

  if (!frozen.provenanceVersion) {
    throw new Error(
      "This pending selection predates generation provenance. Use a new comparison ID.",
    );
  }

  if (saved) {
    assertControlLanguages(saved);
  }

  assertReaderPlan({
    challenger: frozen.challengerModel,
    incumbent: frozen.variants.incumbent?.model,
    readers: frozen.readers,
  });

  if (options.stopAfterFreeze) {
    return null;
  }

  if (options.sealOnly && frozen.generate && frozen.slots.some((run) => !run.challenger)) {
    throw new Error(
      "This selection requires generation. Use a new comparison ID to seal only saved outputs.",
    );
  }

  if (frozen.generate) {
    await checkPendingGeneration({ dir, frozen, options, resumed: Boolean(saved) });
  }

  const currentGenerationSource =
    frozen.generationSource && (await generationSourceHash(options.task.id));

  const sealedCases = await settleWithConcurrency({
    concurrency: GENERATION_CONCURRENCY,
    items: [...Map.groupBy(frozen.slots, (slot) => slot.caseId).values()],
    run: (slots) => sealCase({ currentGenerationSource, dir, frozen, slots, task: options.task }),
  });

  const runsCompared = sealedCases.flatMap((sealed) => {
    if (sealed.status === "rejected") {
      throw sealed.reason;
    }

    return sealed.value;
  });

  const outputs = await readOutputs(dir, { controls: frozen.controls, runsCompared });

  const variant =
    frozen.variants.challenger ??
    (frozen.generationSource
      ? requestedVariant({
          model: resolveModel(frozen.challengerModel),
          sourceHash: frozen.generationSource,
        })
      : null);

  if (!variant) {
    throw new Error("Select a saved challenger variant or enable generation.");
  }

  const systemPrompts = [
    ...new Set(
      runsCompared.flatMap(({ challenger }) =>
        challenger?.systemPromptHash ? [challenger.systemPromptHash] : [],
      ),
    ),
  ].toSorted();

  const variants = {
    ...frozen.variants,
    challenger: frozen.generationSource
      ? {
          ...variant,
          systemPromptHash:
            systemPrompts.length > 1 ? hashJson(systemPrompts) : (systemPrompts[0] ?? null),
        }
      : variant,
  };

  const measured = {
    challenger: measuredVariant(
      variants.challenger,
      runsCompared.map((run) => run.challenger),
    ),
    incumbent:
      variants.incumbent &&
      measuredVariant(
        variants.incumbent,
        runsCompared.map((run) => run.incumbent),
      ),
  };

  const packets = buildPackets(
    { ...frozen, runsCompared, variants: measured },
    outputs,
    options.task.readerOutput,
  );

  return writeRecord(path.join(dir, "manifest.json"), manifestSchema, {
    ...frozen,
    packets,
    runsCompared,
    variants: measured,
  });
}

function measuredVariant(variant: Variant, slots: Run["challenger"][]): Variant {
  const levels = new Set(slots.flatMap((slot) => slot?.reasoning ?? []));

  if (levels.size === 0) {
    return variant;
  }

  return { ...variant, reasoning: levels.size === 1 ? ([...levels][0] ?? "unknown") : "mixed" };
}

async function freezeChallenger({
  challenger,
  generate,
  taskId,
}: {
  challenger: Awaited<ReturnType<typeof source>>;
  generate: boolean;
  taskId: string;
}) {
  if (!generate) {
    return { generationSource: undefined, variant: challenger.variant };
  }

  const generationSource = await generationSourceHash(taskId);

  return {
    generationSource,
    variant: requestedVariant({ model: challenger.model, sourceHash: generationSource }),
  };
}

async function controlBlobs(controls: z.infer<typeof controlsSchema>, image: boolean) {
  const blobs = new Map<string, string | Buffer>();

  await Promise.all(
    controls.pairs.flatMap(({ clean, flawed }) =>
      [clean, flawed].map(async (item) => {
        if ((typeof item !== "string") !== image) {
          throw new TypeError("The control bank needs the same output type as the task.");
        }

        if (typeof item !== "string") {
          const data = await readBlob(path.join("datasets", "controls"), item.image);
          blobs.set(item.image, data);
        }
      }),
    ),
  );

  return blobs;
}

function assertOutputType({
  challenger,
  incumbent,
  task,
}: {
  challenger: Awaited<ReturnType<typeof source>>;
  incumbent: Awaited<ReturnType<typeof source>> | null;
  task: RegisteredTask;
}) {
  if ([challenger, incumbent].some((variant) => variant && !supportsModel(task, variant.model))) {
    throw new Error("Choose a model that generates the task’s output type.");
  }
}

function readerControls(
  controls: z.infer<typeof controlsSchema> | null,
  read: RegisteredTask["readerOutput"],
) {
  if (!controls || !read) {
    return controls;
  }

  return {
    pairs: controls.pairs.map((pair) => ({
      ...pair,
      clean:
        typeof pair.clean === "string"
          ? read({ input: pair.input, output: pair.clean })
          : pair.clean,
      flawed:
        typeof pair.flawed === "string"
          ? read({ input: pair.input, output: pair.flawed })
          : pair.flawed,
    })),
  };
}

async function freeze(options: PrepareOptions) {
  const { task } = options;

  const cases = task.testCases
    .filter((item) => options.caseIds.length === 0 || options.caseIds.includes(item.id))
    .map((tc) => ({
      expectations: tc.expectations ?? "",
      expected: tc.expected,
      id: tc.id,
      input: tc.userInput,
      language: getTestCaseLanguage(tc) ?? "unknown",
    }));

  if (options.caseIds.some((id) => !cases.some((candidate) => candidate.id === id))) {
    throw new Error("Unknown selected case.");
  }

  const runIds = new Set(getTestCaseRunIds({ runsPerTestCase: options.runs, testCases: cases }));

  const [challenger, incumbent, controls] = await Promise.all([
    source(task.id, options.challenger, runIds),
    options.incumbent ? source(task.id, options.incumbent, runIds) : null,
    readOptional(
      path.join("datasets", "controls", `${identifier.parse(options.bank)}.json`),
      controlsSchema,
    ),
  ]);

  if (incumbent && !incumbent.variant) {
    throw new Error("Select an existing incumbent or omit it for an audit.");
  }

  const image = task.output === "image";

  assertOutputType({ challenger, incumbent, task });

  const readers = freezeReaders({
    challenger: challenger.model.id,
    incumbent: incumbent?.model.id,
    requested: options.readers,
    reserve: options.reserve,
  });

  const selection = plannedSelection.parse({
    cases,
    challengerModel: challenger.model.id,
    codeCheck: image ? "background and frame" : task.codeChecks && "code checks",
    controls: readerControls(controls, task.readerOutput),
    criteria: task.criteria ?? (image ? task.scoreCategories : []) ?? [],
    date: new Date().toISOString(),
    id: options.id,
    latencyBudget: task.latencyBudget ?? null,
    priorities: task.priorities,
    protocols: { checkQuotes: true, reader: readerProtocol, verifier: verifierProtocol },
    question: options.question,
    readers,
    requiresAnswerKeyCheck: task.requiresAnswerKeyCheck,
    reserveCap: options.reserveCap,
    runs: options.runs,
    taskId: task.id,
    variants: { challenger: challenger.variant, incumbent: incumbent?.variant ?? null },
    version: 1,
  });

  if (
    selection.criteria.length === 0 ||
    controls?.pairs.some(
      (pair) => !selection.criteria.some((candidate) => candidate.id === pair.criterion),
    )
  ) {
    throw new Error("The control bank needs to match the task criteria.");
  }

  assertControlLanguages(selection);

  const blobs = await controlBlobs(selection.controls, image);

  const slots = cases.flatMap((tc) =>
    Array.from({ length: options.runs }, (_, index) => {
      const runId = `${tc.id}-${index + 1}`;
      const inputHash = hashJson(tc.input);

      const run: z.infer<typeof runSchema> = {
        caseId: tc.id,
        challenger: null,
        failures: [],
        incumbent: null,
        run: index + 1,
      };

      (["incumbent", "challenger"] as const).forEach((side) => {
        const src = side === "incumbent" ? incumbent : challenger;

        if (!src) {
          return;
        }

        const artifacts = src.artifacts.filter(
          (artifact) => artifact.runId === runId && artifact.inputHash === inputHash,
        );

        for (const artifact of artifacts) {
          if ("slot" in artifact) {
            if (run[side]) {
              throw new Error(
                `Several saved outputs match ${side} run ${runId}. Choose one variant.`,
              );
            }

            run[side] = artifact.slot;
            blobs.set(artifact.slot.hash, artifact.output);
          } else {
            run.failures.push({
              costUsd: artifact.costUsd,
              message: artifact.message,
              reason: artifact.reason,
              side,
            });
          }
        }
      });

      return run;
    }),
  );

  const generate = options.generate && !challenger.variant;

  if (generate) {
    assertTakesNewRuns(challenger.model);
    await assertPromptsCurrent([task.id]);
  }

  const generation = generationForecast({
    generate,
    history: challenger.forecastCosts,
    plan: selection,
    slots,
  });

  const [byReader, answerKeys] = options.sealOnly
    ? [[], 0]
    : await Promise.all([
        forecastReads(selection, slots, blobs, Boolean(incumbent), generate),
        forecastKeySolves({ generate, manifest: selection, outputs: blobs, slots, task }),
      ]);

  await confirmForecast({
    answerKeys,
    byReader,
    confirm: options.confirm,
    generation,
    limit: options.limit,
  });

  const dir = directory(task.id, options.id);

  const { generationSource, variant } = await freezeChallenger({
    challenger,
    generate,
    taskId: task.id,
  });

  await Promise.all(
    [...blobs].map(([key, data]) => writeBytes(path.join(dir, "outputs", key), data)),
  );

  return writeRecord(path.join(dir, "selection.json"), frozenSchema, {
    ...selection,
    generate,
    generationSource,
    provenanceVersion: 1,
    slots,
    variants: { ...selection.variants, challenger: variant },
  });
}

type Frozen = z.infer<typeof frozenSchema>;
type Run = z.infer<typeof runSchema>;

const runFile = (dir: string, { caseId, run }: Pick<Run, "caseId" | "run">) =>
  path.join(dir, "runs", `${sha256(JSON.stringify([caseId, run]))}.json`);

const runIdOf = ({ caseId, run }: Pick<Run, "caseId" | "run">) =>
  getTestCaseRunId({ runNumber: run, testCaseId: caseId });

// A resume can reach runs never generated. They take the same retirement check and, unless this
// invocation confirms, the same forecast against its own limit that a first freeze takes.
async function checkPendingGeneration({
  dir,
  frozen,
  options,
  resumed,
}: {
  dir: string;
  frozen: Frozen;
  options: PrepareOptions;
  resumed: boolean;
}) {
  const sealed = await Promise.all(
    frozen.slots.map((slot) => readOptional(runFile(dir, slot), runSchema)),
  );

  const runs = frozen.slots.map((slot, index) => sealed[index] ?? slot);

  if (runs.every((run) => run.challenger || sealed.includes(run))) {
    return;
  }

  assertTakesNewRuns(resolveModel(frozen.challengerModel));
  await assertPromptsCurrent([options.task.id]);

  if (!resumed) {
    return;
  }

  const pending = runs.filter((run) => !sealed.includes(run));

  const saved = await source(options.task.id, `${frozen.challengerModel}@current`);

  const history = [
    ...slotForecastCosts(
      sealed.flatMap((run, index) =>
        run?.challenger && !frozen.slots[index]?.challenger
          ? [{ runId: runIdOf(run), slot: run.challenger }]
          : [],
      ),
    ),
    ...saved.forecastCosts,
  ];

  const blobs = new Map(
    Object.entries(await readOutputs(dir, { controls: frozen.controls, runsCompared: runs })),
  );

  const [byReader, answerKeys] = await Promise.all([
    forecastReads(frozen, runs, blobs, Boolean(frozen.variants.incumbent), true),
    forecastKeySolves({
      generate: true,
      manifest: frozen,
      outputs: blobs,
      slots: runs,
      task: options.task,
    }),
  ]);

  await confirmForecast({
    answerKeys,
    byReader,
    confirm: options.confirm,
    generation: generationForecast({ generate: true, history, plan: frozen, slots: pending }),
    limit: options.limit,
  });
}

type SealInput = {
  currentGenerationSource?: string;
  dir: string;
  frozen: Frozen;
  task: RegisteredTask;
};

// A case's runs go in order so each later run can be checked against the system prompt its first
// run rendered.
function sealCase({ slots, ...input }: SealInput & { slots: Run[] }) {
  return slots.reduce(async (previous, planned) => {
    const sealed = await previous;
    return [...sealed, await sealRun({ ...input, planned, previous: sealed })];
  }, Promise.resolve<Run[]>([]));
}

async function sealRun({
  currentGenerationSource,
  planned,
  dir,
  frozen,
  previous,
  task,
}: SealInput & { planned: Run; previous: Run[] }) {
  const saved = runFile(dir, planned);
  const existing = await readOptional(saved, runSchema);

  if (existing) {
    return existing;
  }

  const run = structuredClone(planned);

  if (!run.challenger && frozen.generate) {
    if (!currentGenerationSource || currentGenerationSource !== frozen.generationSource) {
      throw new Error(
        `The code ${task.id} generates with changed since this comparison was frozen. Restore it or use a new comparison ID.`,
      );
    }

    const casePrompt = previous.find((prior) => prior.challenger)?.challenger?.systemPromptHash;

    await captureEvalImages(() =>
      generateSlot({ casePrompt, dir, frozen, run, sourceHash: currentGenerationSource, task }),
    );
  }

  if (
    run.incumbent &&
    run.challenger &&
    run.incumbent.userPromptHash !== run.challenger.userPromptHash
  ) {
    run.incumbent = null;
  }

  return writeRecord(saved, runSchema, run);
}

/**
 * Comparisons run on flex, so a task whose decision weighs the wait gets its sample here: the
 * first run of the first cases at the tier production runs the challenger at.
 */
type SamplePlan = Pick<Frozen, "cases" | "latencyBudget" | "priorities">;

function isLatencySample({
  frozen,
  run,
}: {
  frozen: SamplePlan;
  run: Pick<Run, "caseId" | "run">;
}): boolean {
  const weighsWait = Boolean(frozen.latencyBudget) || frozen.priorities.first === "latency";

  const sampled = frozen.cases
    .slice(0, LATENCY_SAMPLE.cases)
    .some((testCase) => testCase.id === run.caseId);

  return weighsWait && sampled && run.run <= LATENCY_SAMPLE.runs;
}

async function generateSlot({
  casePrompt,
  dir,
  frozen,
  sourceHash,
  task,
  run,
}: {
  casePrompt?: string;
  dir: string;
  frozen: Frozen;
  sourceHash: string;
  task: RegisteredTask;
  run: Run;
}) {
  const tc = frozen.cases.find((item) => item.id === run.caseId);

  if (!tc) {
    throw new Error("Missing frozen case.");
  }

  const model = resolveModel(frozen.challengerModel);

  const generate = () =>
    generateComparisonRun({
      model,
      runNumber: run.run,
      sourceHash,
      task,
      testCase: {
        expectations: tc.expectations,
        id: tc.id,
        language: tc.language,
        userInput: tc.input,
      },
    });

  const result = isLatencySample({ frozen, run })
    ? await runAtProductionTier(task.id, generate)
    : await generate();

  if (result.output) {
    const entry = result.output;
    const gatewayModelId = entry.generation.model;

    if (isPricedFromOutputs(model.kind)) {
      recordCalls([{ modelId: gatewayModelId, usage: entry }]);
    }

    const costUsd = getRunCost({
      model: { gatewayModelId },
      prices: GATEWAY_PRICES,
      projection: model.kind === "generation" ? priceAtProductionTier(task.id) : undefined,
      run: entry,
    });

    const spentUsd = getRunCost({ model: { gatewayModelId }, prices: GATEWAY_PRICES, run: entry });

    const produced = variantFor({
      entry,
      generation: entry.generation,
      modelId: frozen.challengerModel,
    });

    if (
      (!casePrompt || casePrompt === produced.systemPromptHash) &&
      isDeepStrictEqual({ ...produced, systemPromptHash: null }, frozen.variants.challenger)
    ) {
      const output = await readRunOutput(entry.output, task.output === "image");

      run.challenger = {
        costUsd,
        durationMs: entry.duration,
        hash: sha256(output),
        ...(task.output === "image" ? { mediaType: "image/webp" as const } : {}),
        reasoning: entry.generation.reasoning,
        spentUsd,
        systemPromptHash: produced.systemPromptHash,
        userPromptHash: promptHashFor(entry),
        wait: outputWait({ modelId: gatewayModelId, output: entry, taskId: task.id }),
      };

      await writeBytes(path.join(dir, "outputs", run.challenger.hash), output);
    } else {
      run.failures.push({
        costUsd,
        reason: "Generated variant differs from frozen variant",
        side: "challenger",
      });
    }
  } else {
    run.failures.push({
      costUsd: result.costUsd,
      message: result.message,
      reason: result.reason,
      side: "challenger",
    });
  }
}

function mean(costs: number[]): number | null {
  return costs.length === 0 ? null : costs.reduce((sum, cost) => sum + cost, 0) / costs.length;
}

/**
 * A run that samples the wait goes out at production's tier, and the rest at the eval's. With no
 * eval-tier history, the production price stands in: it costs more, so the limit still holds.
 */
function generationForecast({
  generate,
  history,
  plan,
  slots,
}: {
  generate: boolean;
  history: ForecastCosts;
  plan: SamplePlan;
  slots: Run[];
}) {
  const missing = slots.filter((slot) => !slot.challenger);

  if (!generate || missing.length === 0) {
    return 0;
  }

  const prices = missing.map((slot) => {
    const runs = pricingRuns(history, runIdOf(slot));
    const production = mean(runs.map((run) => run.production));

    if (isLatencySample({ frozen: plan, run: slot })) {
      return production;
    }

    return mean(runs.flatMap((run) => (run.eval === null ? [] : [run.eval]))) ?? production;
  });

  return prices.every((price) => price !== null)
    ? prices.reduce((sum, price) => sum + price, 0)
    : null;
}
