import {
  type LessonIdea,
  type LessonScreen,
  type PracticeQuestion,
} from "@zoonk/core/brands/courses/get-brand-lesson";
import { isSameContent, mergeContent } from "@zoonk/core/brands/courses/merge-content";
import { type StepKind } from "@zoonk/db/enums";
import { type JsonObject } from "@zoonk/utils/json";
import { type DraftIdea, type LessonDraft, type ScreenDraft } from "./draft-schema";

/** A screen as this person has it: the lesson's own, with what they wrote over it. */
export type ScreenView = {
  beside: LessonScreen["beside"];
  /** Lines someone else changed too, meanwhile. This person's stay in `content`. */
  conflicts: string[][];
  content: JsonObject;
  isChanged: boolean;
  isDrawn: boolean;
  /** Someone else deleted it while this person was writing in it. */
  isGone: boolean;
  /** Someone else changed its picture, or what it shows beside its words, too. */
  isTheirs: boolean;
  /** It says or shows something else, so what our AI answered about it goes. */
  hasNewWords: boolean;
  key: string;
  kind: StepKind;
  live: LessonScreen | null;
  picture: { id: string; url: string } | null;
  sourceTitle: string | null;
};

export type QuestionView = {
  conflicts: string[][];
  content: JsonObject;
  format: string;
  isChanged: boolean;
  isGone: boolean;
  key: string;
  live: PracticeQuestion | null;
};

export function namesOf({ earlierIds, id }: LessonScreen): string[] {
  return [id, ...earlierIds];
}

export function findLive(screens: readonly LessonScreen[], key: string): LessonScreen | undefined {
  return screens.find((screen) => namesOf(screen).includes(key));
}

function toPicture(live: LessonScreen): ScreenView["picture"] {
  return live.picture && { id: live.picture.id, url: live.picture.url };
}

/** Each part is whoever changed it; one both changed stays mine, and is told. */
function mergeBeside({ beside, was }: ScreenDraft, theirs: LessonScreen["beside"]) {
  const before = was?.beside ?? theirs;

  const { conflicts } = mergeContent({
    mine: toParts(beside),
    theirs: toParts(theirs),
    was: toParts(before),
  });

  const pick = <Field extends keyof LessonScreen["beside"]>(field: Field) =>
    JSON.stringify(beside[field]) === JSON.stringify(before[field]) ? theirs[field] : beside[field];

  return {
    isTheirs: conflicts.length > 0,
    value: {
      example: pick("example"),
      hasIcon: pick("hasIcon"),
      source: pick("source"),
      underline: pick("underline"),
    },
  };
}

/** The source as one part, since its page means nothing on another one. */
function toParts({ source, ...beside }: LessonScreen["beside"]) {
  return { ...beside, source: JSON.stringify(source) };
}

function isSamePicture(left: { id: string } | null, right: { id: string } | null): boolean {
  return (left?.id ?? null) === (right?.id ?? null);
}

function mergePicture({ isDrawn, picture, was }: ScreenDraft, live: LessonScreen) {
  const before = was?.pictureId ? { id: was.pictureId } : null;
  const isMine = isDrawn || !isSamePicture(picture, before);

  return {
    isTheirs:
      isMine && !isSamePicture(before, live.picture) && !isSamePicture(picture, live.picture),
    picture: isMine ? picture : toPicture(live),
  };
}

function viewLive(live: LessonScreen, draft: LessonDraft): ScreenView {
  const written = namesOf(live).flatMap((name) => draft.screens[name] ?? [])[0];

  const same = {
    beside: live.beside,
    conflicts: [],
    content: live.content,
    hasNewWords: false,
    isChanged: false,
    isDrawn: false,
    isGone: false,
    isTheirs: false,
    key: live.id,
    kind: live.kind,
    live,
    picture: toPicture(live),
    sourceTitle: live.source?.title ?? null,
  };

  if (!written?.was) {
    return same;
  }

  const { conflicts, content } = mergeContent({
    mine: written.content,
    theirs: live.content,
    was: written.was.content,
  });

  const beside = mergeBeside(written, live.beside);
  const { isTheirs, picture } = mergePicture(written, live);

  const hasNewWords =
    written.isDrawn ||
    !isSamePicture(picture, live.picture) ||
    !isSameContent(content, live.content) ||
    JSON.stringify(beside.value.source) !== JSON.stringify(live.beside.source);

  return {
    ...same,
    beside: beside.value,
    conflicts,
    content,
    hasNewWords,
    isChanged: hasNewWords || !isSameContent(beside.value, live.beside),
    isDrawn: written.isDrawn,
    isTheirs: isTheirs || beside.isTheirs,
    picture,
    sourceTitle:
      beside.value.source?.id === live.beside.source?.id ? same.sourceTitle : written.sourceTitle,
  };
}

function viewOwn(key: string, written: ScreenDraft): ScreenView {
  const { beside, content, isDrawn, kind, picture, sourceTitle, was } = written;

  return {
    beside,
    conflicts: [],
    content,
    hasNewWords: true,
    isChanged: true,
    isDrawn,
    isGone: was !== null,
    isTheirs: false,
    key,
    kind,
    live: null,
    picture,
    sourceTitle,
  };
}

/**
 * The lesson's screens as this person has them. A colleague's own changes to the list stay in it:
 * one they added sits where they put it, and one they deleted stays only while this person wrote in
 * it. A screen this person deleted comes back once a colleague changes its words.
 */
export function viewScreens({
  draft,
  screens,
}: {
  draft: LessonDraft;
  screens: readonly LessonScreen[];
}): ScreenView[] {
  const { order } = draft;

  if (!order) {
    const orphans = Object.entries(draft.screens).filter(([key]) => !findLive(screens, key));

    return [
      ...screens.map((live) => viewLive(live, draft)),
      ...orphans.map(([key, written]) => viewOwn(key, written)),
    ];
  }

  const views = order.keys.flatMap((key) => {
    const live = findLive(screens, key);
    const written = draft.screens[key];

    if (live) {
      return [viewLive(live, draft)];
    }

    return written ? [viewOwn(key, written)] : [];
  });

  const placed = new Set(views.flatMap((view) => view.live?.id ?? []));

  const isDeletedHere = (live: LessonScreen) =>
    namesOf(live).some((name) => {
      const was = order.deleted[name];
      return was !== undefined && isSameContent(was, live.content);
    });

  return screens.reduce((list, live, index) => {
    if (placed.has(live.id) || isDeletedHere(live)) {
      return list;
    }

    const before = new Set(screens.slice(0, index).map(({ id }) => id));
    const at = list.findLastIndex((view) => view.live && before.has(view.live.id));
    return list.toSpliced(at + 1, 0, viewLive(live, draft));
  }, views);
}

export function viewQuestions({
  draft,
  questions,
}: {
  draft: LessonDraft;
  questions: readonly PracticeQuestion[];
}): QuestionView[] {
  const live = questions.flatMap((question): QuestionView[] => {
    const { content, format, id } = question;
    const written = draft.questions[id];
    const base = { conflicts: [], content, format, isGone: false, key: id, live: question };

    if (!written?.was) {
      return [{ ...base, isChanged: false }];
    }

    if (written.isDeleted) {
      return isSameContent(written.was, content) ? [] : [{ ...base, isChanged: false }];
    }

    const merged = mergeContent({ mine: written.content, theirs: content, was: written.was });
    return [{ ...base, ...merged, isChanged: !isSameContent(merged.content, content) }];
  });

  const own = Object.entries(draft.questions).flatMap(([key, { content, isDeleted, was }]) =>
    isDeleted || questions.some(({ id }) => id === key)
      ? []
      : [
          {
            conflicts: [],
            content,
            format: "multipleChoice",
            isChanged: true,
            isGone: was !== null,
            key,
            live: null,
          },
        ],
  );

  return [...live, ...own];
}

export function viewIdeas({ draft, ideas }: { draft: LessonDraft; ideas: readonly LessonIdea[] }): {
  isTheirs: boolean;
  list: DraftIdea[];
} {
  if (!draft.ideas) {
    return {
      isTheirs: false,
      list: ideas.map(({ about, ...idea }, from) => ({
        ...idea,
        about: about ?? "",
        from,
        key: `${from}`,
      })),
    };
  }

  return {
    isTheirs: JSON.stringify(draft.ideas.was) !== JSON.stringify(ideas),
    list: draft.ideas.list,
  };
}

/** A closing screen says the ideas the lesson's map shows, so they're written once. */
export function showsIdeas(view: Pick<ScreenView, "content" | "kind">, ideaCount: number): boolean {
  return view.kind === "summary" && (ideaCount > 0 || !Array.isArray(view.content.ideas));
}
