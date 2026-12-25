import {
  type BrandLessonDetail,
  type LessonIdea,
  type LessonScreen,
} from "@zoonk/core/brands/courses/get-brand-lesson";
import { toAnswerKey } from "@zoonk/core/brands/courses/saved-answer";
import { type StepKind } from "@zoonk/db/enums";
import { type JsonObject } from "@zoonk/utils/json";
import { takeTheirs } from "./content-paths";
import { type LessonDraft, NO_DRAFT, type ScreenDraft } from "./draft-schema";
import {
  type QuestionView,
  type ScreenView,
  findLive,
  listInTheirOrder,
  showsIdeas,
  toOwnAnswers,
  toSeen,
  viewIdeas,
  viewScreens,
} from "./draft-views";

type ScreenChange = Partial<
  Pick<ScreenDraft, "beside" | "content" | "isDrawn" | "picture" | "sourceTitle">
>;

function writeScreen(draft: LessonDraft, view: ScreenView, change: ScreenChange): LessonDraft {
  const { beside, conflicts, content, isDrawn, isTheirs, key, kind, live, picture, sourceTitle } =
    view;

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

/** What someone changes on a screen, worked out from what it says by the time it's written. */
export type ScreenEdit = (view: ScreenView) => ScreenChange;

export function changeScreen({
  draft,
  edit,
  key,
  screens,
}: {
  draft: LessonDraft;
  edit: ScreenEdit;
  key: string;
  screens: readonly LessonScreen[];
}): LessonDraft {
  const view = viewScreens({ draft, screens }).find((row) => row.key === key);
  return view ? writeScreen(draft, view, edit(view)) : draft;
}

/**
 * Lets go of `paths` for what someone else put there, and of the picture and marks only when those
 * are what both changed.
 */
export function takeTheirScreen(
  draft: LessonDraft,
  view: ScreenView,
  paths: readonly string[][],
): LessonDraft {
  const { content, isTheirs, live } = view;

  if (!live) {
    return draft;
  }

  return writeScreen(
    draft,
    { ...view, isTheirs: false },
    {
      content: takeTheirs(live.content, paths)(content),
      ...(isTheirs && {
        beside: live.beside,
        isDrawn: false,
        picture: live.picture && { id: live.picture.id, url: live.picture.url },
        sourceTitle: live.source?.title ?? null,
      }),
    },
  );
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
  return {
    ...draft,
    order: {
      base: screens.map(({ key }) => key),
      deleted: { ...draft.order?.deleted, ...deleted },
      keys,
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
function withoutPlace(draft: LessonDraft, key: string): LessonDraft {
  return {
    ...draft,
    answers: without(draft.answers, ({ placeId }) => placeId === key),
    questions: without(draft.questions, (_, name) => name === key),
    screens: without(draft.screens, (_, name) => name === key),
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
    deleted: live ? { [key]: toSeen(live) } : {},
    draft: { ...withoutPlace(draft, key), ideas: hasRecap ? draft.ideas : null },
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
  view: { key },
}: {
  at: number;
  before: LessonDraft;
  draft: LessonDraft;
  screens: readonly LessonScreen[];
  view: ScreenView;
}): LessonDraft {
  const keys = viewScreens({ draft, screens }).map((view) => view.key);

  const back: LessonDraft = {
    ...draft,
    answers: { ...without(before.answers, ({ placeId }) => placeId !== key), ...draft.answers },
    ideas: draft.ideas ?? before.ideas,
    order: draft.order && {
      ...draft.order,
      deleted: without(draft.order.deleted, (_, name) => name === key),
    },
    screens: { ...draft.screens, ...without(before.screens, (_, name) => name !== key) },
  };

  return withOrder({ draft: back, keys: keys.toSpliced(at, 0, key), screens });
}

export function deleteQuestion(
  draft: LessonDraft,
  { content, key, live }: QuestionView,
): LessonDraft {
  const left = withoutPlace(draft, key);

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
  const before = draft.questions[key];
  const was = live && conflicts.length === 0 ? live.content : (before?.was ?? null);
  const written = { content, isDeleted: false, sent: before?.sent ?? null, was, wasAnswers: [] };

  return { ...draft, questions: { ...draft.questions, [key]: written } };
}

/** Not once it's live: it keeps what it said as it went live, so what changed since is told apart. */
function isAdded(rows: readonly { key: string }[], key: string, was: unknown): boolean {
  return !was && !findLive(rows, key);
}

/**
 * A draft as its person presses Publish. The press keeps its name until they hear what came of it,
 * and what they add remembers what it said, so neither goes live twice.
 */
export function startPress(
  draft: LessonDraft,
  lesson: Pick<BrandLessonDetail, "questions" | "screens">,
): LessonDraft & { requestKey: string } {
  return {
    ...draft,
    questions: Object.fromEntries(
      Object.entries(draft.questions).map(([key, question]) => [
        key,
        isAdded(lesson.questions, key, question.was)
          ? { ...question, sent: question.content }
          : question,
      ]),
    ),
    requestKey: draft.requestKey ?? crypto.randomUUID(),
    screens: Object.fromEntries(
      Object.entries(draft.screens).map(([key, screen]) => {
        const { beside, content, picture, was } = screen;
        const sent = { beside, content, pictureId: picture?.id ?? null };
        return [key, isAdded(lesson.screens, key, was) ? { ...screen, sent } : screen];
      }),
    ),
  };
}

/**
 * Lets go of what just went live (`pressed`), and of nothing someone else changed first (`kept`). A
 * picture that finished uploading after the press wasn't sent, so its screen stays.
 */
export function settleDraft({
  draft,
  kept,
  pressed,
}: {
  draft: LessonDraft;
  kept: readonly string[];
  pressed: LessonDraft;
}): LessonDraft {
  const drop = <Row>(rows: Record<string, Row>) => without(rows, (_, key) => !kept.includes(key));
  const deleted = drop(draft.order?.deleted ?? {});
  const keepsOrder = kept.includes("order") || Object.keys(deleted).length > 0;

  return {
    ...NO_DRAFT,
    answers: without(
      draft.answers,
      ({ asked, placeId }) => !kept.includes(toAnswerKey(placeId, asked)),
    ),
    ideas: kept.includes("ideas") ? draft.ideas : null,
    order: draft.order && keepsOrder ? { ...draft.order, deleted } : null,
    questions: drop(draft.questions),
    screens: without(
      draft.screens,
      (screen, key) => !kept.includes(key) && screen === pressed.screens[key],
    ),
    topics: drop(draft.topics),
  };
}
