import "server-only";
import { type SafeReturn, safeAsync } from "@zoonk/utils/error";
import { type TTSVoice } from "@zoonk/utils/languages";
import { logWarning } from "@zoonk/utils/logger";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type TaskProvenance } from "../../provenance/task-provenance";
import { type ClipAddition, hearClipEnding } from "./hear-clip-ending";
import { hearClipReading } from "./hear-clip-reading";
import {
  type ClipHearing,
  PRONUNCIATION_LISTENS,
  isClipAddition,
  judgeClip,
  pickFallbackClip,
} from "./judge-clip";
import { type ClipVoicingPlan, planClipVoicing } from "./plan-clip-voicing";
import { type SpeechModelName } from "./speech-models";
import {
  type LanguageAudioUsage,
  type VoicedClip,
  voiceClipWithModel,
} from "./voice-clip-with-model";

/** `promptVersion` covers the voice and the instructions it was read with. */
export type SpeechProvenance = Pick<
  TaskProvenance,
  "generatedAt" | "model" | "promptVersion" | "runId"
>;

function vetoReason(model: string): string {
  return `${model} didn't read the word with its language's sounds`;
}

function addedReason({ added, model }: { added: ClipAddition; model: string }): string {
  return `${model} added ${added} to the clip`;
}

type Unkept = ClipHearing & { clip: VoicedClip; reason: string };

type Outcome =
  | { clip: VoicedClip; status: "kept" }
  | (Unkept & { status: "unkept" })
  | { reason: string; status: "failed" };

async function voiceAndHear({
  analytics,
  language,
  model,
  plan,
  text,
  usage,
  voice,
}: {
  analytics?: AiGenerationContext;
  language: string;
  model: SpeechModelName;
  plan: ClipVoicingPlan;
  text: string;
  usage?: LanguageAudioUsage;
  voice?: TTSVoice;
}): Promise<Outcome> {
  const [requestedModel = model] = plan.models;

  const voicing = await voiceClipWithModel({
    analytics,
    language,
    lookAlike: plan.lookAlike,
    model,
    requestedModel,
    text,
    ...(usage ? { usage } : {}),
    ...(voice ? { voice } : {}),
  });

  if (voicing.status !== "voiced") {
    return { reason: voicing.reason, status: "failed" };
  }

  const { audio } = voicing.clip;
  const { lookAlike } = plan;

  const [ending, ...readings] = await Promise.all([
    plan.owesEndingCheck
      ? hearClipEnding({ analytics, audio, language, text })
      : ("clean" as const),
    ...(lookAlike
      ? Array.from({ length: PRONUNCIATION_LISTENS }, () =>
          hearClipReading({ analytics, audio, language, lookAlike, text }),
        )
      : []),
  ]);

  const verdict = judgeClip({ ending, readings });

  if (verdict === "keep") {
    return { clip: voicing.clip, status: "kept" };
  }

  const reason =
    verdict === "added" && isClipAddition(ending)
      ? addedReason({ added: ending, model })
      : vetoReason(model);

  return { clip: voicing.clip, ending, readings, reason, status: "unkept" };
}

/**
 * Walks the models in order. When no clip passes its checks, the best one is kept
 * ({@link pickFallbackClip}), so a checker's false alarm never leaves a word silent. When none
 * voices it, the error names each model's failure, since the last one alone reads like that model's
 * fault.
 */
async function voiceWithFallback({
  failures = [],
  models,
  unkept = [],
  ...input
}: Omit<Parameters<typeof voiceAndHear>[0], "model"> & {
  failures?: readonly string[];
  models: readonly SpeechModelName[];
  unkept?: readonly Unkept[];
}): Promise<VoicedClip> {
  const [model, ...remainingModels] = models;

  if (!model) {
    const fallback = pickFallbackClip(unkept);

    if (fallback) {
      logWarning(
        "No speech model's clip passed its checks; keeping the best:",
        failures.join("; "),
      );

      return fallback;
    }

    throw new Error(`Every speech model failed: ${failures.join("; ") || "none to try"}`);
  }

  const outcome = await voiceAndHear({ ...input, model });

  if (outcome.status === "kept") {
    return outcome.clip;
  }

  return voiceWithFallback({
    ...input,
    failures: [...failures, `${model}: ${outcome.reason}`],
    models: remainingModels,
    unkept: outcome.status === "unkept" ? [...unkept, outcome] : unkept,
  });
}

/**
 * The whole voicing in one call, for a learner waiting on one clip (`/v1/speech-clips`) and for
 * evals. Background work runs the same pieces one workflow step each (`voiceClip` in the API), so a
 * retry never pays again for what already finished. The result names the model that actually
 * voiced it; every voicing it paid for, kept or not, is recorded once.
 */
export async function generateLanguageAudio({
  analytics,
  checkEnding,
  language,
  model,
  text,
  usage,
  voice,
}: {
  analytics?: AiGenerationContext;
  checkEnding?: boolean;
  language: string;
  model?: SpeechModelName;
  text: string;
  usage?: LanguageAudioUsage;
  voice?: TTSVoice;
}): Promise<SafeReturn<VoicedClip>> {
  return safeAsync(async () => {
    const plan = await planClipVoicing({
      analytics,
      ...(checkEnding === undefined ? {} : { checkEnding }),
      language,
      ...(model ? { model } : {}),
      text,
      ...(usage ? { usage } : {}),
    });

    return voiceWithFallback({
      analytics,
      language,
      models: plan.models,
      plan,
      text,
      ...(usage ? { usage } : {}),
      ...(voice ? { voice } : {}),
    });
  });
}
