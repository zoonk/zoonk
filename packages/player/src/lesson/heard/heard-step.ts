import { type PlayableLibraryStep } from "../lesson-player-types";

type Heard<Step extends { content: { heard?: unknown } }> = Step & {
  content: { heard: NonNullable<Step["content"]["heard"]> };
};

export type HeardStep =
  | Heard<Extract<PlayableLibraryStep, { kind: "check" }>>
  | Heard<Extract<PlayableLibraryStep, { kind: "explanation" }>>;

/** A screen for a child who doesn't read yet: a voice says it, and its answers are pictures. */
export function isHeardStep(step: PlayableLibraryStep | null | undefined): step is HeardStep {
  return (
    (step?.kind === "check" || step?.kind === "explanation") && step.content.heard !== undefined
  );
}

/** Every clip of these screens, in the order a child hears them. */
export function listHeardClips(steps: readonly PlayableLibraryStep[]): (string | null)[] {
  return steps
    .filter((step) => isHeardStep(step))
    .flatMap(({ voice }) => [
      voice?.audioUrl ?? null,
      ...(voice?.count ?? []).map(({ audioUrl }) => audioUrl),
      ...Object.values(voice?.options ?? {}).flatMap(({ audioUrl, reasonAudioUrl }) => [
        audioUrl,
        reasonAudioUrl,
      ]),
    ]);
}
