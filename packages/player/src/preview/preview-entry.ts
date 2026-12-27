import {
  type PlayableLibraryLesson,
  type PlayableLibraryStep,
} from "@zoonk/core/lesson-player/playable-lesson";
import { previewAnswer } from "./preview-answers";

export type PreviewState = "answering" | "checked" | "explore" | "missed" | "reading";

/**
 * `next` are the screens after the first, played in the same lesson; `lesson` sets the lesson's own
 * fields, such as the language it teaches.
 */
export type PreviewEntry = {
  group: string;
  id: string;
  label: string;
  lesson?: Partial<
    Pick<
      PlayableLibraryLesson,
      "drawing" | "icons" | "language" | "summary" | "targetLanguage" | "title"
    >
  >;
  next?: () => PlayableLibraryStep[];
  screen: (state: PreviewState) => PlayableLibraryStep;
  states: readonly PreviewState[];
};

function previewId(entryId: string): string {
  return `preview-${entryId}`;
}

function statesOf(screen: PlayableLibraryStep): readonly PreviewState[] {
  if (previewAnswer({ missed: false, step: screen })) {
    return previewAnswer({ missed: true, step: screen })
      ? ["answering", "checked", "missed"]
      : ["answering", "checked"];
  }

  const asks = "exercise" in screen || screen.kind === "activity" || screen.kind === "spokenAnswer";
  return asks ? ["answering"] : ["reading"];
}

export function entry({
  explore,
  group,
  id,
  label,
  lesson,
  next,
  screen,
}: Omit<PreviewEntry, "next" | "screen" | "states"> & {
  explore?: (id: string) => PlayableLibraryStep;
  next?: (id: string) => PlayableLibraryStep[];
  screen: (id: string) => PlayableLibraryStep;
}): PreviewEntry {
  const build = (state: PreviewState) =>
    state === "explore" && explore ? explore(previewId(id)) : screen(previewId(id));

  const states = statesOf(build("answering"));

  return {
    group,
    id,
    label,
    lesson,
    next: next && (() => next(previewId(id))),
    screen: build,
    states: explore ? ["explore", ...states] : states,
  };
}
