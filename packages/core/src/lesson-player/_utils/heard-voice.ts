import "server-only";
import { findClipUrls } from "../../audio/shared-speech-clips";
import { listHeardLines } from "../../library/lessons/heard/heard-lines";
import { type PlayableLibraryStep, type PlayableVoice } from "../playable-lesson";

type HeardStep = Extract<PlayableLibraryStep, { kind: "check" | "explanation" }>;

function isHeardStep(step: PlayableLibraryStep): step is HeardStep {
  return (step.kind === "check" || step.kind === "explanation") && Boolean(step.content.heard);
}

function toVoice(step: HeardStep, urls: ReadonlyMap<string, string>): PlayableVoice {
  const find = (text: string) => urls.get(text) ?? null;

  return step.kind === "check"
    ? {
        audioUrl: find(step.content.question),
        options: Object.fromEntries(
          step.content.options.map(({ id, reason, text }) => [
            id,
            { audioUrl: find(text), reasonAudioUrl: find(reason) },
          ]),
        ),
      }
    : { audioUrl: find(step.content.text) };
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

  const texts = heard.flatMap(({ content }) => listHeardLines(content));
  const urls = await findClipUrls({ language, teamId, texts });
  return steps.map((step) => (isHeardStep(step) ? { ...step, voice: toVoice(step, urls) } : step));
}
