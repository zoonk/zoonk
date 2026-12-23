import {
  type LessonIdea,
  type LessonScreen,
  type PracticeQuestion,
} from "@zoonk/core/brands/courses/get-brand-lesson";
import { toAnswerKey } from "@zoonk/core/brands/courses/saved-answer";
import { type StepKind } from "@zoonk/db/enums";
import { type JsonObject } from "@zoonk/utils/json";
import { type LessonDraft, NO_DRAFT, type ScreenDraft } from "./draft-schema";
import {
  type QuestionView,
  type ScreenView,
  findLive,
  listInTheirOrder,
  namesOf,
  showsIdeas,
  toOwnAnswers,
  toSeen,
  viewIdeas,
  viewScreens,
} from "./draft-views";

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

  const sent = before?.sent ?? null;

  return {
    ...draft,
    screens: {
      ...draft.screens,
      [key]: { beside, content, isDrawn, kind, picture, sent, sourceTitle, was, ...change },
    },
  };
}

const NOTHING_BESIDE = { example: null, hasIcon: false, source: null, underline: null };

type Order = NonNullable<LessonDraft["order"]>;

function withOrder({
  deleted = {},
  draft,
  keys,
  screens,
}: {
  deleted?: Order["deleted"];
  draft: LessonDraft;
  keys: string[];
  screens: readonly LessonScreen[];
}): LessonDraft {
  // By the name the draft knows each by, so one someone else deletes keeps its place.
  const toDraftName = (key: string) => {
    const live = findLive(screens, key);
    return (live && namesOf(live).find((name) => draft.screens[name])) ?? key;
  };

  return {
    ...draft,
    order: {
      base: screens.map(({ id }) => id),
      deleted: { ...draft.order?.deleted, ...deleted },
      keys: keys.map((key) => toDraftName(key)),
    },
  };
}

/** Lets go of this person's order for someone else's, and of nothing they added or deleted. */
export function takeTheirOrder(draft: LessonDraft, screens: readonly LessonScreen[]): LessonDraft {
  return withOrder({ draft, keys: listInTheirOrder({ draft, screens }), screens });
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
    sent: null,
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

function without<Row>(rows: Record<string, Row>, isGone: (row: Row, name: string) => boolean) {
  return Object.fromEntries(Object.entries(rows).filter(([name, row]) => !isGone(row, name)));
}

/** What this person wrote on a screen or a question, whose card is the only place to read it. */
function withoutPlace(draft: LessonDraft, names: ReadonlySet<string>): LessonDraft {
  return {
    ...draft,
    answers: without(draft.answers, ({ placeId }) => names.has(placeId)),
    questions: without(draft.questions, (_, name) => names.has(name)),
    screens: without(draft.screens, (_, name) => names.has(name)),
  };
}

/** Takes a screen out with all this person wrote on it, the lesson's ideas once no screen says them. */
export function deleteScreen({
  draft,
  ideas,
  screens,
  view: { key, live },
}: {
  draft: LessonDraft;
  ideas: readonly LessonIdea[];
  screens: readonly LessonScreen[];
  view: ScreenView;
}): LessonDraft {
  const left = viewScreens({ draft, screens }).filter((view) => view.key !== key);
  const { list } = viewIdeas({ draft, ideas });
  const hasRecap = left.some((view) => showsIdeas(view, list.length));

  return withOrder({
    deleted: live ? { [live.id]: toSeen(live) } : {},
    draft: {
      ...withoutPlace(draft, new Set([key, ...(live ? namesOf(live) : [])])),
      ideas: hasRecap ? draft.ideas : null,
    },
    keys: left.map((view) => view.key),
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
  const keys = viewScreens({ draft, screens }).map((view) => view.key);

  const back: LessonDraft = {
    ...draft,
    answers: { ...without(before.answers, ({ placeId }) => !names.has(placeId)), ...draft.answers },
    ideas: draft.ideas ?? before.ideas,
    order: draft.order && {
      ...draft.order,
      deleted: without(draft.order.deleted, (_, name) => names.has(name)),
    },
    screens: { ...draft.screens, ...without(before.screens, (_, name) => !names.has(name)) },
  };

  return withOrder({ draft: back, keys: keys.toSpliced(at, 0, key), screens });
}

export function deleteQuestion(
  draft: LessonDraft,
  { content, key, live }: QuestionView,
): LessonDraft {
  const left = withoutPlace(draft, new Set([key, ...(live ? namesOf(live) : [])]));

  return live
    ? {
        ...left,
        questions: {
          ...left.questions,
          [key]: {
            content,
            isDeleted: true,
            sent: null,
            was: live.content,
            wasAnswers: toOwnAnswers(live),
          },
        },
      }
    : left;
}

export function writeQuestion(
  draft: LessonDraft,
  { conflicts, key, live }: QuestionView,
  content: JsonObject,
): LessonDraft {
  const name = (live && namesOf(live).find((other) => draft.questions[other])) ?? key;
  const before = draft.questions[name];
  const was = live && conflicts.length === 0 ? live.content : (before?.was ?? null);
  const written = { content, isDeleted: false, sent: before?.sent ?? null, was, wasAnswers: [] };

  return { ...draft, questions: { ...draft.questions, [name]: written } };
}

/**
 * A draft as its person presses Publish. The press keeps its name until they hear what came of it,
 * and what they add remembers what it said, so neither goes live twice.
 */
export function startPress(draft: LessonDraft): LessonDraft & { requestKey: string } {
  return {
    ...draft,
    questions: Object.fromEntries(
      Object.entries(draft.questions).map(([key, question]) => [
        key,
        question.was ? question : { ...question, sent: question.content },
      ]),
    ),
    requestKey: draft.requestKey ?? crypto.randomUUID(),
    screens: Object.fromEntries(
      Object.entries(draft.screens).map(([key, screen]) => {
        const { beside, content, picture, was } = screen;
        const sent = { beside, content, pictureId: picture?.id ?? null };
        return [key, was ? screen : { ...screen, sent }];
      }),
    ),
  };
}

/** Lets go of what just went live, and of nothing someone else changed first (`kept`). */
export function settleDraft({
  draft,
  kept,
  questions,
  screens,
}: {
  draft: LessonDraft;
  kept: readonly string[];
  questions: readonly PracticeQuestion[];
  screens: readonly LessonScreen[];
}): LessonDraft {
  const isKept = (key: string) => {
    const live = findLive(screens, key) ?? findLive(questions, key);
    return kept.some((id) => id === key || (live && namesOf(live).includes(id)));
  };

  const drop = <Row>(rows: Record<string, Row>) => without(rows, (_, name) => !isKept(name));
  const deleted = drop(draft.order?.deleted ?? {});
  const keepsOrder = kept.includes("order") || Object.keys(deleted).length > 0;

  return {
    ...NO_DRAFT,
    answers: without(draft.answers, ({ asked, placeId }) => {
      const live = findLive(screens, placeId) ?? findLive(questions, placeId);
      const names = [placeId, ...(live ? namesOf(live) : [])];
      return !names.some((name) => kept.includes(toAnswerKey(name, asked)));
    }),
    ideas: kept.includes("ideas") ? draft.ideas : null,
    order: draft.order && keepsOrder ? { ...draft.order, deleted } : null,
    questions: drop(draft.questions),
    screens: drop(draft.screens),
    topics: without(draft.topics, (_, id) => !kept.includes(id)),
  };
}
