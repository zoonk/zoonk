import "server-only";
import { findClipUrls } from "../../audio/shared-speech-clips";
import { placeCounted } from "../../library/lessons/heard/count-places";
import { listCountLines, listHeardLines } from "../../library/lessons/heard/heard-lines";
import { type PlayableLibraryStep, type PlayableVoice } from "../playable-lesson";

type HeardStep = Extract<PlayableLibraryStep, { kind: "check" | "explanation" }>;

function isHeardStep(step: PlayableLibraryStep): step is HeardStep {
  return (step.kind === "check" || step.kind === "explanation") && Boolean(step.content.heard);
}

type Urls = ReadonlyMap<string, string>;

function toVoice({
  language,
  step,
  urls,
}: {
  language: string;
  step: HeardStep;
  urls: Urls;
}): PlayableVoice {
  const find = (text: string) => urls.get(text) ?? null;
  const counted = step.content.image?.counted;
  const count = counted ? placeCounted({ counted, language, urls }) : [];
  const counting = count.length > 0 && { count };

  return step.kind === "check"
    ? {
        ...counting,
        audioUrl: find(step.content.question),
        options: Object.fromEntries(
          step.content.options.map(({ id, reason, text }) => [
            id,
            { audioUrl: find(text), reasonAudioUrl: find(reason) },
          ]),
        ),
      }
    : { ...counting, audioUrl: find(step.content.text) };
}

/** Puts on each screen a child hears the clips that say it, read together for the whole lesson. */
export async function withVoice({
  language,
  steps,
  teamId,
}: {
  language: string;
  steps: PlayableLibraryStep[];
  /** The team whose private lesson it is. */
  teamId: string | null;
}): Promise<PlayableLibraryStep[]> {
  const heard = steps.filter((step) => isHeardStep(step));

  if (heard.length === 0) {
    return steps;
  }

  const texts = heard.flatMap(({ content }) => [
    ...listHeardLines(content),
    ...listCountLines({ content, language }),
  ]);

  const urls = await findClipUrls({ language, teamId, texts });

  return steps.map((step) =>
    isHeardStep(step) ? { ...step, voice: toVoice({ language, step, urls }) } : step,
  );
}
