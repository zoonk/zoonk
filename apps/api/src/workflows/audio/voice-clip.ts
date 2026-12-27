import {
  type ClipVoicingPlan,
  buildClipVoicingPlan,
  owesWordIpa,
} from "@zoonk/ai/tasks/audio/clip-voicing-plan";
import {
  type ClipHearing,
  type ClipReading,
  PRONUNCIATION_LISTENS,
  judgeClip,
  pickFallbackClip,
} from "@zoonk/ai/tasks/audio/judge-clip";
import { type WordReading } from "@zoonk/ai/tasks/audio/language-audio-prompt";
import { type SpeechModelName } from "@zoonk/ai/tasks/audio/speech-models";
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
  hearCandidateSoundsStep,
  isCandidateTranscribedStep,
  matchCandidateReadingStep,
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
  /**
   * For a line whoever hears it can't read, such as a young child: one that says anything else is voiced again,
   * and none is kept over a wrong one.
   */
  mustSayText?: boolean;
  /** Models whose clip is being replaced. */
  skipModels?: readonly string[];
  /** For a replacement shown only once it's heard: a check that can't answer throws. */
  strictEnding?: boolean;
  text: string;
  usage?: "alphabetSymbol";
};

/**
 * `passed`: false when no clip passed its checks and this one still beats none.
 * `unvoiceable`: every voice answered and every clip was unusable, so another run would pay for
 * the same; callers record it.
 */
export type VoiceClipResult =
  | { candidate: ClipCandidate; passed: boolean; status: "voiced" }
  | { status: "unvoiceable" };

async function keepOnly(voiced: readonly ClipCandidate[], kept: ClipCandidate | null) {
  const unused = voiced.filter((candidate) => candidate !== kept);

  if (unused.length > 0) {
    await discardClipCandidatesStep(unused.map(({ url }) => url));
  }
}

type Heard = ClipHearing & { clip: ClipCandidate; verdict: ReturnType<typeof judgeClip> };

type Clip = {
  analytics: ClipAnalytics;
  destination: ClipDestination;
  language: string;
  reading?: WordReading;
  text: string;
};

type Context = Pick<VoiceClipInput, "mustSayText" | "strictEnding" | "usage"> & {
  clip: Clip;
  plan: ClipVoicingPlan;
};

/**
 * `voiced` is every clip stored so far, shared so a failure can still delete them. `unkept` holds
 * the clips that may still beat none.
 */
type Walk = {
  kept: ClipCandidate | null;
  /** How the next try asks for a word's reading: the other way from the try before it. */
  readingClearly: boolean;
  unkept: readonly Heard[];
  unreachable: boolean;
  voiced: ClipCandidate[];
};

/**
 * A listener writes down what a word's clip says, then that is matched to the wanted reading. Its
 * `otherSounds` doesn't decide: untold which reading is wanted, it calls a rarer one, like 好 read
 * hào, wrong.
 */
async function hearWantedReading({
  clip,
  reading,
  url,
}: {
  clip: Clip;
  reading: WordReading;
  url: string;
}): Promise<ClipReading> {
  const { heard, reading: said } = await hearCandidateSoundsStep({ ...clip, url });

  return said === "otherWords" || !heard
    ? "nonNative"
    : matchCandidateReadingStep({ ...clip, heard, reading });
}

function hearReadings({
  clip,
  lookAlike,
  url,
}: {
  clip: Clip;
  lookAlike: ClipVoicingPlan["lookAlike"];
  url: string;
}): Promise<ClipReading>[] {
  if (clip.reading) {
    return [hearWantedReading({ clip, reading: clip.reading, url })];
  }

  return lookAlike
    ? Array.from({ length: PRONUNCIATION_LISTENS }, () =>
        hearCandidateReadingStep({ ...clip, lookAlike, url }),
      )
    : [];
}

/** A transcript that matches settles it. Otherwise two closer listens do, since a transcriber spells "ma" its own way. */
async function hearText({ clip, url }: { clip: Clip; url: string }): Promise<ClipHearing> {
  if (await isCandidateTranscribedStep({ ...clip, url })) {
    return { ending: "clean", readings: ["native"] };
  }

  const [ending, { reading }] = await Promise.all([
    hearCandidateEndingStep({ ...clip, strict: true, url }),
    hearCandidateSoundsStep({ ...clip, url }),
  ]);

  return { ending, readings: [reading === "right" ? "native" : "nonNative"] };
}

async function hearEnding({ clip, plan, strictEnding = false }: Context, url: string) {
  const ending = plan.owesEndingCheck
    ? await hearCandidateEndingStep({ ...clip, strict: strictEnding, url })
    : ("clean" as const);

  return { ending, readings: [] };
}

async function hear(context: Context, candidate: ClipCandidate): Promise<Heard> {
  const { clip, mustSayText, plan } = context;
  const { url } = candidate;

  const [{ ending, readings: said }, ...listens] = await Promise.all([
    mustSayText ? hearText({ clip, url }) : hearEnding(context, url),
    ...hearReadings({ clip, lookAlike: plan.lookAlike, url }),
  ]);

  const readings = [...said, ...listens];
  return { clip: candidate, ending, readings, verdict: judgeClip({ ending, readings }) };
}

/** Each model voices only after the one before it failed: the next model is the retry. */
async function walkModels(
  context: Context,
  [model, ...rest]: readonly SpeechModelName[],
  walk: Walk,
): Promise<Walk> {
  if (!model || walk.kept) {
    return walk;
  }

  const { clip, mustSayText, plan, usage } = context;
  const [requestedModel = model] = plan.models;

  const voicing = await voiceClipCandidateStep({
    ...clip,
    lookAlike: plan.lookAlike,
    model,
    readingClearly: walk.readingClearly,
    requestedModel,
    ...(usage ? { usage } : {}),
  });

  const readingClearly = !walk.readingClearly;

  if (voicing.status !== "voiced") {
    const unreachable = walk.unreachable || voicing.status === "unavailable";
    return walkModels(context, rest, { ...walk, readingClearly, unreachable });
  }

  walk.voiced.push(voicing.candidate);
  const heard = await hear(context, voicing.candidate);

  if (heard.verdict === "keep") {
    return { ...walk, kept: heard.clip };
  }

  // A homograph's clip that said the other meaning says another word, not the word with an accent.
  const beatsNone = !mustSayText && (heard.verdict === "added" || !clip.reading);

  return walkModels(context, rest, {
    ...walk,
    readingClearly,
    unkept: beatsNone ? [...walk.unkept, heard] : walk.unkept,
  });
}

/**
 * A clip that failed its checks still beats none, unless the caller already has a clip and needs a
 * clean one: then a voice that couldn't be reached may still give it one, so the caller tries again
 * later instead of settling.
 */
function keptClip(walk: Walk, strictEnding: boolean): ClipCandidate | null {
  if (walk.kept) {
    return walk.kept;
  }

  return strictEnding && walk.unreachable ? null : pickFallbackClip(walk.unkept);
}

/** Deletes every clip but the one returned. */
async function settle(walk: Walk, strictEnding: boolean): Promise<VoiceClipResult> {
  const kept = keptClip(walk, strictEnding);
  await keepOnly(walk.voiced, kept);

  if (kept) {
    return { candidate: kept, passed: kept === walk.kept, status: "voiced" };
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
  mustSayText,
  reading,
  skipModels,
  strictEnding,
  text,
  usage,
}: VoiceClipInput): Promise<VoiceClipResult> {
  const analytics = { ...content, traceId: getWorkflowMetadata().workflowRunId };

  const clip = { analytics, destination, language, ...(reading ? { reading } : {}), text };

  const voicing = { ...clip, ...(skipModels && { skipModels }), ...(usage && { usage }) };

  const plan = owesWordIpa(voicing)
    ? await planClipStep(voicing)
    : buildClipVoicingPlan({ ...voicing, lookAlike: null });

  const context = { clip, mustSayText, plan, strictEnding, usage };
  const voiced: ClipCandidate[] = [];
  const start = { kept: null, readingClearly: false, unkept: [], unreachable: false, voiced };

  // Said again by the same voice first, so a lesson keeps one.
  const models = mustSayText ? [...plan.models.slice(0, 1), ...plan.models] : plan.models;

  const walk = await walkModels(context, models.slice(0, maxVoicings), start).catch(
    async (error: unknown) => {
      await keepOnly(voiced, null);
      throw error;
    },
  );

  return settle(walk, strictEnding ?? false);
}
