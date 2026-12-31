import { type GenerateImageResult } from "ai";
import { getModelFamily } from "../_utils/model-family";
import { computeCallCostUsd } from "../pricing/call-cost";
import { sumKnown } from "./combine-task-provenance";
import { readGatewayMetadata } from "./gateway-metadata";
import { type TaskGenerationInput, type TaskRunDetails, startTaskRun } from "./run-task-generation";
import { type TaskProvenance } from "./task-provenance";

type ImageGeneration = Pick<GenerateImageResult, "calls" | "images" | "usage">;

/**
 * The last provider call's image is the one kept; the gateway's routing metadata names the model
 * that drew it, which differs from the requested one after a fallback.
 */
function buildImageTaskProvenance({
  generation,
  requestedModel,
  ...details
}: TaskRunDetails & { generation: ImageGeneration; requestedModel: string }): TaskProvenance {
  const lastCall = generation.calls.at(-1);
  const gateway = readGatewayMetadata(lastCall?.providerMetadata);
  const model = gateway.servedModel ?? lastCall?.response.modelId ?? requestedModel;

  const usage = {
    images: generation.images.length,
    inputTokens: generation.usage.inputTokens,
    outputTokens: generation.usage.outputTokens,
    totalTokens: generation.usage.totalTokens,
  };

  return {
    ...details,
    costUsd: computeCallCostUsd({ charge: gateway.charge, model, usage }),
    credential: gateway.credential,
    gatewayCostUsd: sumKnown(
      generation.calls.map((call) => readGatewayMetadata(call.providerMetadata).costUsd),
    ),
    model,
    provider: gateway.servedProvider ?? getModelFamily(requestedModel),
    requestedModel,
    usage,
  };
}

export async function runImageTaskGeneration<TGeneration extends ImageGeneration>({
  generate,
  requestedModel,
  ...input
}: TaskGenerationInput & {
  generate: () => Promise<TGeneration>;
  requestedModel: string;
}): Promise<{ provenance: TaskProvenance; result: TGeneration }> {
  const run = startTaskRun(input);
  const result = await run.attempt(generate, requestedModel);

  const provenance = await run.finish((details) =>
    buildImageTaskProvenance({ ...details, generation: result, requestedModel }),
  );

  return { provenance, result };
}
