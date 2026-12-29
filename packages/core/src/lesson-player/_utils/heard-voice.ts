import "server-only";
import { findClipUrls } from "../../audio/shared-speech-clips";
import { layOutCounted } from "../../library/lessons/heard/counted-layout";
import { listCountLines, listHeardLines } from "../../library/lessons/heard/heard-lines";
import {
  type CountedPlace,
  type PlayableLibraryStep,
  type PlayableVoice,
} from "../playable-lesson";

type HeardStep = Extract<PlayableLibraryStep, { kind: "check" | "explanation" }>;

function isHeardStep(step: PlayableLibraryStep): step is HeardStep {
  return (step.kind === "check" || step.kind === "explanation") && Boolean(step.content.heard);
}

type Urls = ReadonlyMap<string, string>;

/** Each thing of the screen's picture a child can touch to count, in the order it's counted. */
function toCount({
  language,
  step: { content },
  urls,
}: {
  language: string;
  step: HeardStep;
  urls: Urls;
}): CountedPlace[] | undefined {
  const lines = listCountLines({ content, language });

  if (!content.image?.counted || lines.length === 0) {
    return undefined;
  }

  const { height, places, side, width } = layOutCounted({
    canvas: "landscape",
    groups: content.image.counted.groups,
  });

  return places.map(({ x, y }, index) => ({
    audioUrl: urls.get(lines[index] ?? "") ?? null,
    height: side / height,
    left: x / width,
    text: lines[index] ?? "",
    top: y / height,
    width: side / width,
  }));
}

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
  const count = toCount({ language, step, urls });
  const counting = count && { count };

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
