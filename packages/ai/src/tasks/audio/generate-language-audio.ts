import "server-only";
import { type SafeReturn, safeAsync } from "@zoonk/utils/error";
import { type TTSVoice } from "@zoonk/utils/languages";
import { logError } from "@zoonk/utils/logger";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type TaskProvenance } from "../../provenance/task-provenance";
import { type ClipAddition, hearClipEnding } from "./hear-clip-ending";
import { hearClipReading } from "./hear-clip-reading";
import { PRONUNCIATION_LISTENS, isClipAddition, judgeClip } from "./judge-clip";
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

type Outcome =
  | { clip: VoicedClip; status: "kept" }
  | { added: ClipAddition; clip: VoicedClip; status: "added" }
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

  if (verdict === "veto") {
    return { reason: vetoReason(model), status: "failed" };
  }

  if (verdict === "added" && isClipAddition(ending)) {
    return { added: ending, clip: voicing.clip, status: "added" };
  }

  return { clip: voicing.clip, status: "kept" };
}

/**
 * Walks the models in order. When every model adds to its clip, the first such clip is kept, so a
 * checker's false alarm never leaves a word silent. When none voices it, the log names each
 * model's failure, since the last one alone reads like that model's fault.
 */
async function voiceWithFallback({
  failures = [],
  firstAdded,
  models,
  ...input
}: Omit<Parameters<typeof voiceAndHear>[0], "model"> & {
  failures?: readonly string[];
  firstAdded?: Extract<Outcome, { status: "added" }>;
  models: readonly SpeechModelName[];
}): Promise<VoicedClip> {
  const [model, ...remainingModels] = models;

  if (!model) {
    if (firstAdded) {
      logError(
        "Every speech model added to its clip; keeping the first:",
        addedReason({ added: firstAdded.added, model: firstAdded.clip.provenance.model }),
      );

      return firstAdded.clip;
    }

    logError("All TTS providers failed after retries:", failures.join("; "));
    throw new Error(failures.at(-1)?.split(": ").slice(1).join(": ") ?? "No speech model");
  }

  const outcome = await voiceAndHear({ ...input, model });

  if (outcome.status === "kept") {
    return outcome.clip;
  }

  return voiceWithFallback({
    ...input,
    failures: [
      ...failures,
      `${model}: ${outcome.status === "added" ? addedReason({ added: outcome.added, model }) : outcome.reason}`,
    ],
    firstAdded: firstAdded ?? (outcome.status === "added" ? outcome : undefined),
    models: remainingModels,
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
