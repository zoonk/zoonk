import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { hash } from "./comparisons/identity";
import { entries, readOptionalText, writeBytes } from "./comparisons/storage";
import { getBaseTestCaseId } from "./test-case-runs";
import { type ModelOutputs, type RegisteredTask, type TestCase } from "./types";

const EVAL_RESULTS_DIR = path.join(process.cwd(), "eval-results");
const OUTPUTS_DIR = path.join(EVAL_RESULTS_DIR, "outputs");

function getOutputsFilePath(taskId: string, modelId: string): string {
  const modelPath = modelId.replaceAll("/", "-");
  return path.join(OUTPUTS_DIR, taskId, `${modelPath}.json`);
}

export function findTestCaseForOutput({
  task,
  testCaseId,
}: {
  task: Pick<RegisteredTask, "testCases">;
  testCaseId: string;
}): TestCase | null {
  const baseId = getBaseTestCaseId(testCaseId);
  return task.testCases.find((testCase) => testCase.id === baseId) ?? null;
}

function isActive(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ESRCH") {
      return false;
    }

    throw error;
  }
}

export async function withImageGeneration<T>(
  taskId: string,
  modelId: string,
  generate: () => Promise<T>,
) {
  const locks = path.join(os.tmpdir(), "zoonk-eval-image-generations");
  const prefix = `${hash(getOutputsFilePath(taskId, modelId))}-`;
  const owner = `${prefix}${process.pid}`;
  const marker = path.join(locks, owner);

  await fs.mkdir(locks, { recursive: true });
  await fs.writeFile(marker, "", { flag: "wx" });

  try {
    const markers = await fs.readdir(locks);

    if (
      markers.some(
        (file) =>
          file.startsWith(prefix) && file !== owner && isActive(Number(file.slice(prefix.length))),
      )
    ) {
      throw new Error("This model is already generating images.");
    }

    return await generate();
  } finally {
    await fs.rm(marker, { force: true });
  }
}

export async function saveModelOutputs(
  taskId: string,
  modelId: string,
  outputs: ModelOutputs,
): Promise<void> {
  const filePath = getOutputsFilePath(taskId, modelId);
  await writeBytes(filePath, JSON.stringify(outputs, null, 2), true);
}

export async function removeModelOutputRuns({
  modelId,
  runIds,
  taskId,
}: {
  modelId: string;
  runIds: ReadonlySet<string>;
  taskId: string;
}): Promise<void> {
  const outputs = await loadModelOutputs(taskId, modelId);

  if (!outputs) {
    return;
  }

  await saveModelOutputs(taskId, modelId, {
    ...outputs,
    failedRuns: outputs.failedRuns?.filter((run) => !runIds.has(run.testCaseId)),
    outputs: outputs.outputs.filter((output) => !runIds.has(output.testCaseId)),
  });
}

export async function loadModelOutputs(
  taskId: string,
  modelId: string,
): Promise<ModelOutputs | null> {
  const data = await readOptionalText(getOutputsFilePath(taskId, modelId));
  return data === null ? null : (JSON.parse(data) as ModelOutputs);
}

export async function getAllOutputsForTask(taskId: string): Promise<Map<string, ModelOutputs>> {
  const taskDir = path.join(OUTPUTS_DIR, taskId);
  const files = await entries(taskDir);

  const fileContents = await Promise.all(
    files
      .filter((file) => file.isFile() && file.name.endsWith(".json"))
      .map(async (file) => {
        const data = await fs.readFile(path.join(taskDir, file.name), "utf8");
        return JSON.parse(data) as ModelOutputs;
      }),
  );

  return new Map(fileContents.map((outputs) => [outputs.modelId, outputs]));
}
