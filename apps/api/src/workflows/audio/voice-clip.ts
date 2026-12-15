import { type ClipEnding } from "@zoonk/ai/tasks/audio/hear-clip-ending";
import { PRONUNCIATION_LISTENS, judgeClip } from "@zoonk/ai/tasks/audio/judge-clip";
import { type WordReading } from "@zoonk/ai/tasks/audio/language-audio-prompt";
import {
  type ClipAnalytics,
  type ClipCandidate,
  type ClipDestination,
} from "@zoonk/core/audio/voice-clip";
import { getWorkflowMetadata } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import {
  discardClipCandidatesStep,
  hearCandidateEndingStep,
  hearCandidateReadingStep,
  planClipStep,
  voiceClipCandidateStep,
} from "./steps/voice-clip-steps";

export type VoiceClipInput = {
  analytics?: ContentAnalytics;
  destination: ClipDestination;
  language: string;
  reading?: WordReading;
  /** Fewer voicings than the models available, such as for a clip already playing. */
  maxVoicings?: number;
  /** Models whose clip is being replaced. */
  skipModels?: readonly string[];
  /** For a replacement shown only once it's heard: a check that can't answer throws. */
  strictEnding?: boolean;
  text: string;
  usage?: "alphabetSymbol";
};

/**
 * `added`: every voicing said more than its text, and this one, the first, still beats no clip.
 * `unvoiceable`: every voice answered and every clip was unusable, so another run would pay for
 * the same; callers record it.
 */
export type VoiceClipResult =
  | { candidate: ClipCandidate; ending: "added" | "clean" | "unchecked"; status: "voiced" }
  | { status: "unvoiceable" };

async function keepOnly(voiced: readonly ClipCandidate[], kept: ClipCandidate | null) {
  const unused = voiced.filter((candidate) => candidate !== kept);

  if (unused.length > 0) {
    await discardClipCandidatesStep(unused.map(({ url }) => url));
  }
}

type Heard = {
  candidate: ClipCandidate;
  ending: ClipEnding;
  verdict: ReturnType<typeof judgeClip>;
};

type Plan = Awaited<ReturnType<typeof planClipStep>>;

type Clip = {
  analytics: ClipAnalytics;
  destination: ClipDestination;
  language: string;
  reading?: WordReading;
  text: string;
};

type Context = Pick<VoiceClipInput, "strictEnding" | "usage"> & { clip: Clip; plan: Plan };

/** `voiced` is every clip stored so far, shared so a failure can still delete them. */
type Walk = {
  firstAdded: ClipCandidate | null;
  kept: Heard | null;
  unreachable: boolean;
  voiced: ClipCandidate[];
};

async function hear(
  { clip, plan, strictEnding = false }: Context,
  candidate: ClipCandidate,
): Promise<Heard> {
  const { lookAlike } = plan;
  const { url } = candidate;

  const listens = lookAlike ? PRONUNCIATION_LISTENS : 0;

  const [ending, ...readings] = await Promise.all([
    plan.owesEndingCheck
      ? hearCandidateEndingStep({ ...clip, strict: strictEnding, url })
      : ("clean" as const),
    ...Array.from({ length: clip.reading ? 1 : listens }, () =>
      hearCandidateReadingStep({ ...clip, lookAlike, url }),
    ),
  ]);

  return { candidate, ending, verdict: judgeClip({ ending, readings }) };
}

/** Each model voices only after the one before it failed: the next model is the retry. */
async function walkModels(
  context: Context,
  [model, ...rest]: readonly Plan["models"][number][],
  walk: Walk,
): Promise<Walk> {
  if (!model || walk.kept) {
    return walk;
  }

  const { clip, plan, usage } = context;
  const [requestedModel = model] = plan.models;

  const voicing = await voiceClipCandidateStep({
    ...clip,
    lookAlike: plan.lookAlike,
    model,
    requestedModel,
    ...(usage ? { usage } : {}),
  });

  if (voicing.status !== "voiced") {
    const unreachable = walk.unreachable || voicing.status === "unavailable";
    return walkModels(context, rest, { ...walk, unreachable });
  }

  walk.voiced.push(voicing.candidate);
  const heard = await hear(context, voicing.candidate);

  return walkModels(context, rest, {
    ...walk,
    firstAdded: walk.firstAdded ?? (heard.verdict === "added" ? heard.candidate : null),
    kept: heard.verdict === "keep" ? heard : null,
  });
}

/**
 * A clip whose only fault is saying more than its text still beats none, unless the caller already
 * has a clip and needs a clean one: then a voice that couldn't be reached may still give it one, so
 * the caller tries again later instead of settling.
 */
function keptClip(walk: Walk, strictEnding: boolean): ClipCandidate | null {
  if (walk.kept) {
    return walk.kept.candidate;
  }

  return strictEnding && walk.unreachable ? null : walk.firstAdded;
}

/** Deletes every clip but the one returned. */
async function settle(walk: Walk, strictEnding: boolean): Promise<VoiceClipResult> {
  const kept = keptClip(walk, strictEnding);
  await keepOnly(walk.voiced, kept);

  if (walk.kept) {
    const { candidate, ending } = walk.kept;
    return { candidate, ending: ending === "unchecked" ? "unchecked" : "clean", status: "voiced" };
  }

  if (kept) {
    return { candidate: kept, ending: "added", status: "voiced" };
  }

  if (walk.unreachable) {
    throw new Error("No voice could be reached for the clip");
  }

  return { status: "unvoiceable" };
}

/**
 * Voices a word, sentence, alphabet card or passage one paid call per step, for any workflow: a
 * retry pays only for the call that failed, never again for the IPA, voicings or listens before it.
 * The models are tried in order, each once, and the checks run in parallel after each voicing. Every
 * candidate but the one returned is deleted. Throws when a step keeps failing or no voice could be
 * reached, which a later run may fix.
 */
export async function voiceClip({
  analytics: content,
  destination,
  language,
  maxVoicings,
  reading,
  skipModels,
  strictEnding,
  text,
  usage,
}: VoiceClipInput): Promise<VoiceClipResult> {
  const analytics: ClipAnalytics = {
    ...(content?.distinctId ? { distinctId: content.distinctId } : {}),
    ...(content?.goalId ? { goalId: content.goalId } : {}),
    traceId: getWorkflowMetadata().workflowRunId,
  };

  const clip = { analytics, destination, language, ...(reading ? { reading } : {}), text };

  const plan = await planClipStep({
    ...clip,
    ...(skipModels ? { skipModels } : {}),
    ...(usage ? { usage } : {}),
  });

  const context = { clip, plan, strictEnding, usage };
  const voiced: ClipCandidate[] = [];
  const start = { firstAdded: null, kept: null, unreachable: false, voiced };

  const walk = await walkModels(context, plan.models.slice(0, maxVoicings), start).catch(
    async (error: unknown) => {
      await keepOnly(voiced, null);
      throw error;
    },
  );

  return settle(walk, strictEnding ?? false);
}
