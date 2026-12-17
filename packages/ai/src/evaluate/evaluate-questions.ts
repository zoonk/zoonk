import "server-only";
import { Experimental_DecisionLanguageModel } from "@ai-sdk/provider-utils/experimental-decision";
import { isBlockedTestCall } from "@zoonk/utils/blocked-test-call";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { getPromptVersion } from "@zoonk/utils/prompt-version";
import {
  type Experimental_DecisionModel,
  type Experimental_DecisionQuestion,
  type Experimental_DecisionResult,
  type Experimental_DecisionState,
  experimental_decide,
  wrapLanguageModel,
} from "ai";
import { getModelFamily } from "../_utils/model-family";
import { NO_PROMPT_TRAINING } from "../data-protection";
import { zoonkGateway } from "../gateway";
import { computeCallCostUsd } from "../pricing/call-cost";
import { type AiGenerationContext } from "../provenance/ai-generation-event";
import { captureAiGeneration } from "../provenance/ai-generation-sink";
import { billedCallMiddleware } from "../provenance/billed-calls";
import { readGatewayMetadata } from "../provenance/gateway-metadata";
import { startTaskRun } from "../provenance/run-task-generation";
import { toEvaluationRunRecord } from "./evaluation-event";
import { fitsTokenLimit } from "./evaluation-limits";
import {
  JEV_MODEL_ID,
  getEvaluationTokenLimit,
  isNativeEvaluationModel,
} from "./evaluation-models";
import { type EvaluationRunAnswer, captureEvaluationRun } from "./evaluation-run-sink";
import { EvaluationTimeoutError } from "./evaluation-timeout";
import { formatUntrustedInput } from "./untrusted-input";

type EvaluationQuestions = Record<string, Exclude<Experimental_DecisionQuestion, { type: "box" }>>;

type EvaluationFile = { data: Uint8Array; mediaType: string };

function toDecisionState({
  files,
  state,
}: {
  files: readonly EvaluationFile[];
  state: string;
}): Experimental_DecisionState {
  if (files.length === 0) {
    return state;
  }

  return [
    { text: state, type: "text" },
    ...files.map((file) => ({ data: file.data, mediaType: file.mediaType, type: "file" as const })),
  ];
}

function getEvaluationModel(modelId: string): Experimental_DecisionModel {
  if (isNativeEvaluationModel(modelId)) {
    return zoonkGateway.decisionModel(modelId);
  }

  // The middleware sees only language models: a native decision model reports usage only with an
  // answer that passes.
  return new Experimental_DecisionLanguageModel({
    model: wrapLanguageModel({
      middleware: billedCallMiddleware,
      model: zoonkGateway.languageModel(modelId),
    }),
  });
}

const TIMEOUT_MS = 10_000;

export type EvaluationRunDetails = {
  /** The fallback when the requested model failed. */
  model: string;
  requestedModel: string;
  latencyMs: number;
  state: string;
  usage: { inputTokens: number; outputTokens: number };
};

type EvaluationRun<QUESTIONS extends EvaluationQuestions> = EvaluationRunDetails & {
  answers: Experimental_DecisionResult<QUESTIONS>["answers"];
};

function selectModel({
  fallbackModel,
  model,
  questions,
  state,
}: {
  fallbackModel?: string;
  model: string;
  questions: EvaluationQuestions;
  state: string;
}): string {
  const limit = getEvaluationTokenLimit(model);

  if (limit === null || fitsTokenLimit({ limit, questions, state })) {
    return model;
  }

  if (!fallbackModel) {
    throw new Error(`Input is over ${model}'s token limit and no fallback model was given.`);
  }

  return fallbackModel;
}

/**
 * A deadline that runs out, even while the AI SDK waits to retry, is a timeout
 * (`EvaluationTimeoutError`), never the cancellation the SDK reports it as.
 */
async function runModel<QUESTIONS extends EvaluationQuestions>({
  analytics,
  model,
  questions,
  state,
  task,
}: {
  analytics?: AiGenerationContext;
  model: string;
  questions: QUESTIONS;
  state: Experimental_DecisionState;
  task: string;
}) {
  const deadline = AbortSignal.timeout(TIMEOUT_MS);

  const taskRun = startTaskRun({ analytics, systemPrompt: JSON.stringify(questions), task });

  const result = await taskRun
    .attempt(
      () =>
        experimental_decide({
          abortSignal: deadline,
          model: getEvaluationModel(model),
          providerOptions: { gateway: NO_PROMPT_TRAINING },
          questions,
          state,
        }),
      model,
    )
    .catch((error: unknown) => {
      if (deadline.aborted) {
        throw new EvaluationTimeoutError(`${model} didn't answer within ${TIMEOUT_MS} ms.`, {
          cause: error,
        });
      }

      throw error;
    });

  return {
    answers: result.answers,
    model,
    providerMetadata: result.providerMetadata,
    runId: taskRun.runId,
    usage: result.usage,
  };
}

async function logEvaluation({
  analytics,
  input,
  keepInput,
  providerMetadata,
  questions,
  run,
  runId,
  task,
}: {
  analytics?: AiGenerationContext;
  input: Readonly<Record<string, string>>;
  keepInput: boolean;
  providerMetadata: Readonly<Record<string, unknown>> | undefined;
  questions: EvaluationQuestions;
  runId: string;
  run: EvaluationRunDetails & { answers: Readonly<Record<string, EvaluationRunAnswer>> };
  task: string;
}): Promise<void> {
  const gateway = readGatewayMetadata(providerMetadata);

  const provenance = {
    costUsd: computeCallCostUsd({
      charge: gateway.charge,
      model: run.model,
      serviceTier: gateway.serviceTier,
      usage: run.usage,
    }),
    credential: gateway.credential,
    gatewayCostUsd: gateway.costUsd,
    generatedAt: new Date().toISOString(),
    latencyMs: run.latencyMs,
    model: run.model,
    promptVersion: getPromptVersion({ systemPrompt: JSON.stringify(questions) }),
    provider: gateway.servedProvider ?? getModelFamily(run.model),
    requestedModel: run.requestedModel,
    runId,
    serviceTier: gateway.serviceTier,
    usage: run.usage,
  };

  await Promise.all([
    captureAiGeneration({ context: analytics, provenance, task }),
    captureEvaluationRun(
      toEvaluationRunRecord({
        analytics,
        answers: run.answers,
        input,
        keepInput,
        provenance,
        state: run.state,
        task,
      }),
    ),
  ]);
}

/** Oversized inputs skip to the fallback, and an error or timeout reruns the questions on it. */
export async function evaluateQuestions<const QUESTIONS extends EvaluationQuestions>({
  analytics,
  fallbackModel,
  files = [],
  input,
  keepInput = false,
  model = JEV_MODEL_ID,
  questions,
  task,
}: {
  analytics?: AiGenerationContext;
  fallbackModel?: string;
  /** Pictures or other media the questions are about, read after `input`. */
  files?: readonly EvaluationFile[];
  /** Untrusted fields by name, such as `{ USER_INPUT: prompt }`. */
  input: Readonly<Record<string, string>>;
  /**
   * Only for tasks whose input is stored elsewhere anyway; text nobody keeps, such as a memory
   * candidate that may be sensitive, is logged by its hash alone.
   */
  keepInput?: boolean;
  model?: string;
  questions: QUESTIONS;
  /** Matches the task's eval id. */
  task: string;
}): Promise<EvaluationRun<QUESTIONS>> {
  const startedAt = performance.now();
  const state = formatUntrustedInput(input);
  const primaryModel = selectModel({ fallbackModel, model, questions, state });
  const decisionState = toDecisionState({ files, state });

  const primary = await safeAsync(() =>
    runModel({ analytics, model: primaryModel, questions, state: decisionState, task }),
  );

  if (
    primary.error &&
    (!fallbackModel || fallbackModel === primaryModel || isBlockedTestCall(primary.error))
  ) {
    throw primary.error;
  }

  if (primary.error) {
    logWarning(
      `Evaluation with ${primaryModel} failed; retrying with ${fallbackModel}.`,
      primary.error.name,
    );
  }

  const result =
    primary.data ??
    (await runModel({
      analytics,
      model: fallbackModel ?? primaryModel,
      questions,
      state: decisionState,
      task,
    }));

  const run: EvaluationRun<QUESTIONS> = {
    answers: result.answers,
    latencyMs: Math.round(performance.now() - startedAt),
    model: result.model,
    requestedModel: model,
    state,
    usage: {
      inputTokens: result.usage.inputTokens ?? 0,
      outputTokens: result.usage.outputTokens ?? 0,
    },
  };

  await logEvaluation({
    analytics,
    input,
    keepInput,
    providerMetadata: result.providerMetadata,
    questions,
    run,
    runId: result.runId,
    task,
  });

  return run;
}
