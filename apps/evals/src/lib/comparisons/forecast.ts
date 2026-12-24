import fs from "node:fs/promises";
import path from "node:path";
import { checkLocalBudget } from "@zoonk/ai/local-spend/local-budget";
import { getCallCost } from "../cost";
import { keySolveFile } from "../key-check";
import { type RegisteredTask } from "../types";
import { checkFile, keySolveFor } from "./checks";
import { matchingControls } from "./controls";
import { pricesFor } from "./reader-prices";
import { type Manifest, type Reader, checkSchema } from "./schemas";
import { directory, readOptional } from "./storage";

export const DEFAULT_RESERVE_READ_CAP = 2;

const outputTokensByModel: Record<string, number> = {
  "anthropic/claude-haiku-5.5": 10_000,
  "google/gemini-4-neon": 18_000,
  "openai/gpt-6-luna": 4000,
};

const tokens = (value: unknown) => Math.ceil(JSON.stringify(value).length / 4);

export async function forecastReads(
  selection: Pick<
    Manifest,
    "cases" | "readers" | "controls" | "criteria" | "protocols" | "reserveCap"
  >,
  slots: Manifest["runsCompared"],
  blobs: Map<string, string | Buffer>,
  paired: boolean,
  generate: boolean,
) {
  const reserveCap = selection.reserveCap ?? DEFAULT_RESERVE_READ_CAP;

  const matched = slots.filter(
    (slot) =>
      (slot.challenger || generate) &&
      (!paired || slot.incumbent) &&
      (!slot.challenger ||
        !slot.incumbent ||
        slot.challenger.userPromptHash === slot.incumbent.userPromptHash),
  );

  // A seat reads only text, so an image packet goes through the gateway and is priced there.
  const readsImages = [...blobs.values()].some((blob) => typeof blob !== "string");

  const inputTokens = matched.map((slot) => {
    const testCase = selection.cases.find((item) => item.id === slot.caseId);

    const controls = matchingControls({
      controls: selection.controls,
      language: testCase?.language ?? "unknown",
    });

    const banks = controls.length > 0 ? controls : selection.controls.pairs;

    const outputTokens = (key: string | undefined) => {
      const value = blobs.get(key ?? "");
      return typeof value === "string" ? tokens(value) : 2000;
    };

    const rival = outputTokens(slot.incumbent?.hash);
    const challenger = slot.challenger ? outputTokens(slot.challenger.hash) : rival;

    return (
      tokens(selection.protocols.reader) +
      tokens(selection.criteria) +
      2 * tokens(testCase) +
      Math.max(...banks.map((bank) => tokens(bank))) +
      3 * challenger +
      (paired ? rival : 0)
    );
  });

  const prices = await pricesFor(
    selection.readers
      .filter(
        (reader) =>
          matched.length > 0 && reader.channel !== "owner" && !(reader.reserve && reserveCap === 0),
      )
      .map((reader) => reader.model),
  );

  const estimate = (reader: Reader) => {
    let packets = matched.length + (paired ? Math.ceil(matched.length / 2) : 0);

    if (reader.reserve) {
      packets = Math.min(Math.ceil(matched.length / 3), reserveCap);
    }

    if (reader.channel === "owner") {
      packets = new Set(matched.map((slot) => slot.caseId)).size;
    }

    const mean = inputTokens.reduce((a, b) => a + b, 0) / Math.max(inputTokens.length, 1);

    const gatewayUsd =
      reader.channel === "owner" || packets === 0 || (reader.channel === "seat" && !readsImages)
        ? 0
        : packets *
          getCallCost({
            modelId: reader.model,
            prices,
            usage: {
              inputTokens: Math.ceil(mean),
              outputTokens: outputTokensByModel[reader.model] ?? 4000,
            },
          });

    return { estimatedUsd: gatewayUsd, packets, reader, ...(reader.reserve && { reserveCap }) };
  };

  return selection.readers.map(estimate);
}

async function paidKeySolves(taskId: string) {
  const comparisons = path.dirname(directory(taskId, "index"));

  const files = await Array.fromAsync(
    fs.glob(path.join(comparisons, "*", "checks", "*-keys.json")),
  );

  const records = await Promise.all(files.map((file) => readOptional(file, checkSchema)));
  return records.flatMap((record) => (record && record.costUsd > 0 ? [record.costUsd] : []));
}

async function exists(file: string) {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

export async function forecastKeySolves({
  generate,
  manifest,
  outputs,
  slots,
  task,
}: {
  generate: boolean;
  manifest: Pick<Manifest, "cases" | "id" | "requiresAnswerKeyCheck" | "taskId">;
  outputs: Map<string, string | Buffer>;
  slots: Manifest["runsCompared"];
  task: RegisteredTask | null;
}) {
  if (!manifest.requiresAnswerKeyCheck) {
    return 0;
  }

  const needed = await Promise.all(
    slots.flatMap((slot) =>
      (["incumbent", "challenger"] as const).map(async (side) => {
        const output = slot[side];
        const frozen = manifest.cases.find((item) => item.id === slot.caseId);

        if (!output || !frozen) {
          return side === "challenger" && generate;
        }

        const text = outputs.get(output.hash);

        if (
          typeof text !== "string" ||
          (await exists(`${checkFile(manifest, { ...slot, side })}-keys.json`))
        ) {
          return false;
        }

        // The code checks are local and free, and they decide exactly what a solve would read.
        const solve = await keySolveFor({ check: task?.codeChecks, frozen, output: text });
        return solve !== null && !(await exists(keySolveFile(manifest.taskId, solve)));
      }),
    ),
  );

  const pending = needed.filter(Boolean).length;

  if (pending === 0) {
    return 0;
  }

  const history = await paidKeySolves(manifest.taskId);

  return history.length === 0
    ? null
    : (pending * history.reduce((sum, cost) => sum + cost, 0)) / history.length;
}

export async function confirmForecast({
  answerKeys,
  byReader,
  confirm,
  generation,
  limit,
}: {
  answerKeys: number | null;
  byReader: Awaited<ReturnType<typeof forecastReads>>;
  confirm: boolean;
  generation: number | null;
  limit: number;
}) {
  const usd =
    (generation ?? 0) +
    (answerKeys ?? 0) +
    byReader.reduce((accumulator, record) => accumulator + record.estimatedUsd, 0);

  process.stdout.write(
    `${JSON.stringify({
      forecast: {
        answerKeys,
        byReader,
        conditional:
          "Includes a read from every required family on every matched pair. Estimates reverse reads on half of matched pairs and optional reads on a third, up to the cap. Seat reads cost $0; a failed one stops the run instead of falling back to the gateway. Image packets go through the gateway. Answer keys are priced at the task's measured cost per solve, and a saved solve of the same output and case is counted as free. Verification is additional.",
        generation,
        initialGatewayUsd: usd,
      },
    })}\n`,
  );

  await assertWithinForecast({
    confirm,
    limit,
    unknown: generation === null || answerKeys === null,
    usd,
  });
}

/** Shared by `eval:compare` and `eval:run`, so both stop before spending past the same limits. */
export async function assertWithinForecast({
  confirm,
  limit,
  unknown,
  usd,
}: {
  confirm: boolean;
  limit: number;
  unknown: boolean;
  usd: number;
}): Promise<void> {
  // The month's total prints before any approval is asked for, and `--confirm` never passes it. A
  // price nobody measured yet counts as the whole limit once whoever runs it confirms it fits.
  const overBudget = await checkLocalBudget({
    needUsd: unknown && confirm ? Math.max(usd, limit) : usd,
    unknown: unknown && !confirm,
  });

  if (overBudget) {
    throw new Error(overBudget);
  }

  if ((unknown || usd > limit) && !confirm) {
    throw new Error(
      "Forecast exceeds --limit-usd or has no measured cost to go on. Confirm with --confirm.",
    );
  }
}
