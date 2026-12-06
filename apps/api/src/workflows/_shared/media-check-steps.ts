import {
  discardUnshownFile,
  findOwedMediaCheck,
  listOwedMediaChecks,
  recordFailedMediaCheck,
} from "@zoonk/core/library/media/media-checks";

export async function findOwedMediaCheckStep(
  input: Parameters<typeof findOwedMediaCheck>[0],
): Promise<{ checkFailures: number } | null> {
  "use step";

  return findOwedMediaCheck(input);
}

export async function recordFailedMediaCheckStep(
  input: Parameters<typeof recordFailedMediaCheck>[0],
): Promise<void> {
  "use step";

  await recordFailedMediaCheck(input);
}

export async function listOwedMediaChecksStep(
  kind: Parameters<typeof listOwedMediaChecks>[0],
): Promise<string[]> {
  "use step";

  return listOwedMediaChecks(kind);
}

export async function discardUnshownFileStep(
  input: Parameters<typeof discardUnshownFile>[0],
): Promise<void> {
  "use step";

  await discardUnshownFile(input);
}
