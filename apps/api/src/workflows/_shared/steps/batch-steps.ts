import { isBatchPending } from "@zoonk/ai/batched-call";

export async function isBatchPendingStep(batchId: string): Promise<boolean> {
  "use step";
  return isBatchPending(batchId);
}
