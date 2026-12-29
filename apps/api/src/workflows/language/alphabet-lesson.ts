import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { discardClipCandidatesStep } from "../audio/steps/voice-clip-steps";
import { voiceClip } from "../audio/voice-clip";

/** Every card needs its clip: when one can't be voiced, the others' files are deleted too. */
export async function voiceAlphabetClips({
  analytics,
  clips,
  targetLanguage,
}: {
  analytics?: ContentAnalytics;
  clips: readonly string[];
  targetLanguage: string;
}): Promise<Record<string, string>> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- A clip that fails fails the lesson below, with its error, for the lesson's caller to report.
  const voiced = await Promise.allSettled(
    clips.map((text) =>
      voiceClip({
        ...(analytics ? { analytics } : {}),
        destination: { kind: "library", orgSlug: AI_ORG_SLUG },
        language: targetLanguage,
        text,
        usage: "alphabetSymbol",
      }),
    ),
  );

  const candidates = voiced.flatMap((result) =>
    result.status === "fulfilled" && result.value.status === "voiced"
      ? [result.value.candidate]
      : [],
  );

  if (candidates.length < clips.length) {
    await discardClipCandidatesStep(candidates.map(({ url }) => url));
    const rejected = voiced.find((result) => result.status === "rejected");
    throw rejected?.reason ?? new Error("An alphabet card's clip couldn't be voiced");
  }

  return Object.fromEntries(clips.map((text, index) => [text, candidates[index]?.url ?? ""]));
}
