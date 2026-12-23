import { type LessonScreen } from "@zoonk/core/brands/courses/get-brand-lesson";
import { toAnswerKey } from "@zoonk/core/brands/courses/saved-answer";
import { type StepKind } from "@zoonk/db/enums";
import { type JsonObject } from "@zoonk/utils/json";
import { type LessonDraft, NO_DRAFT, type ScreenDraft } from "./draft-schema";
import { type QuestionView, type ScreenView, findLive, namesOf, viewScreens } from "./draft-views";

/** What someone changes on a screen in one go. */
export type ScreenChange = Partial<
  Pick<ScreenDraft, "beside" | "content" | "isDrawn" | "picture" | "sourceTitle">
>;

export function writeScreen(
  draft: LessonDraft,
  view: ScreenView,
  change: ScreenChange,
): LessonDraft {
  const { beside, conflicts, content, isDrawn, isTheirs, kind, live, picture, sourceTitle } = view;
  const key = live ? (namesOf(live).find((name) => draft.screens[name]) ?? view.key) : view.key;
  const before = draft.screens[key];

  // What someone else changed too stays in sight until this person settles it.
  const was =
    live && conflicts.length === 0 && !isTheirs
      ? { beside: live.beside, content: live.content, pictureId: live.picture?.id ?? null }
      : (before?.was ?? null);

  return {
    ...draft,
    screens: {
      ...draft.screens,
      [key]: { beside, content, isDrawn, kind, picture, sourceTitle, was, ...change },
    },
  };
}

const NOTHING_BESIDE = { example: null, hasIcon: false, source: null, underline: null };

function withOrder({
  deleted = {},
  draft,
  keys,
  screens,
}: {
  deleted?: Record<string, JsonObject>;
  draft: LessonDraft;
  keys: string[];
  screens: readonly LessonScreen[];
}): LessonDraft {
  return {
    ...draft,
    order: {
      base: screens.map(({ id }) => id),
      deleted: { ...draft.order?.deleted, ...deleted },
      keys,
    },
  };
}

export function addScreen({
  at,
  content,
  draft,
  kind,
  screens,
}: {
  at: number;
  content: JsonObject;
  draft: LessonDraft;
  kind: StepKind;
  screens: readonly LessonScreen[];
}): { draft: LessonDraft; key: string } {
  const key = crypto.randomUUID();
  const keys = viewScreens({ draft, screens }).map((view) => view.key);

  const added: ScreenDraft = {
    beside: NOTHING_BESIDE,
    content,
    isDrawn: false,
    kind,
    picture: null,
    sourceTitle: null,
    was: null,
  };

  return {
    draft: withOrder({
      draft: { ...draft, screens: { ...draft.screens, [key]: added } },
      keys: keys.toSpliced(at, 0, key),
      screens,
    }),
    key,
  };
}

export function moveScreen({
  by,
  draft,
  key,
  screens,
}: {
  by: -1 | 1;
  draft: LessonDraft;
  key: string;
  screens: readonly LessonScreen[];
}): LessonDraft {
  const keys = viewScreens({ draft, screens }).map((view) => view.key);
  const from = keys.indexOf(key);
  return withOrder({ draft, keys: keys.toSpliced(from, 1).toSpliced(from + by, 0, key), screens });
}

export function deleteScreen({
  draft,
  screens,
  view: { key, live },
}: {
  draft: LessonDraft;
  screens: readonly LessonScreen[];
  view: ScreenView;
}): LessonDraft {
  const keys = viewScreens({ draft, screens }).map((view) => view.key);
  const names = new Set([key, ...(live ? namesOf(live) : [])]);

  return withOrder({
    deleted: live ? { [live.id]: live.content } : {},
    draft: {
      ...draft,
      screens: Object.fromEntries(
        Object.entries(draft.screens).filter(([name]) => !names.has(name)),
      ),
    },
    keys: keys.filter((other) => other !== key),
    screens,
  });
}

/** Undoes a deletion that isn't live yet: the screen as it was then, at its old place. */
export function putBackScreen({
  at,
  before,
  draft,
  screens,
  view: { key, live },
}: {
  at: number;
  before: LessonDraft;
  draft: LessonDraft;
  screens: readonly LessonScreen[];
  view: ScreenView;
}): LessonDraft {
  const names = new Set([key, ...(live ? namesOf(live) : [])]);

  const written = Object.fromEntries(
    Object.entries(before.screens).filter(([name]) => names.has(name)),
  );

  const keys = viewScreens({ draft, screens }).map((view) => view.key);

  const deleted = Object.fromEntries(
    Object.entries(draft.order?.deleted ?? {}).filter(([name]) => !names.has(name)),
  );

  return {
    ...draft,
    order: { base: screens.map(({ id }) => id), deleted, keys: keys.toSpliced(at, 0, key) },
    screens: { ...draft.screens, ...written },
  };
}

export function writeQuestion(
  draft: LessonDraft,
  { conflicts, key, live }: QuestionView,
  content: JsonObject,
): LessonDraft {
  const was = live && conflicts.length === 0 ? live.content : (draft.questions[key]?.was ?? null);

  return { ...draft, questions: { ...draft.questions, [key]: { content, isDeleted: false, was } } };
}

/** Lets go of what just went live, and of nothing someone else changed first (`kept`). */
export function settleDraft({
  draft,
  kept,
  screens,
}: {
  draft: LessonDraft;
  kept: readonly string[];
  screens: readonly LessonScreen[];
}): LessonDraft {
  const isKept = (key: string) => {
    const live = findLive(screens, key);
    return kept.some((id) => id === key || (live && namesOf(live).includes(id)));
  };

  return {
    ...NO_DRAFT,
    answers: Object.fromEntries(
      Object.entries(draft.answers).filter(([, { asked, placeId }]) =>
        kept.includes(toAnswerKey(findLive(screens, placeId)?.id ?? placeId, asked)),
      ),
    ),
    ideas: kept.includes("ideas") ? draft.ideas : null,
    questions: Object.fromEntries(Object.entries(draft.questions).filter(([key]) => isKept(key))),
    screens: Object.fromEntries(Object.entries(draft.screens).filter(([key]) => isKept(key))),
    topics: Object.fromEntries(Object.entries(draft.topics).filter(([id]) => kept.includes(id))),
  };
}
