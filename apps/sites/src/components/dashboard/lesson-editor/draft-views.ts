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
  /** Lines someone else changed too, meanwhile. This person's stay in `content`. */
  conflicts: string[][];
  content: JsonObject;
  isChanged: boolean;
  isDrawn: boolean;
  /** Someone else deleted it while this person was writing in it. */
  isGone: boolean;
  key: string;
  kind: StepKind;
  live: LessonScreen | null;
  picture: { id: string; url: string } | null;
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

function viewLive(live: LessonScreen, draft: LessonDraft): ScreenView {
  const written = namesOf(live).flatMap((name) => draft.screens[name] ?? [])[0];

  const same = {
    conflicts: [],
    content: live.content,
    isChanged: false,
    isDrawn: false,
    isGone: false,
    key: live.id,
    kind: live.kind,
    live,
    picture: toPicture(live),
  };

  if (!written?.was) {
    return same;
  }

  const { conflicts, content } = mergeContent({
    mine: written.content,
    theirs: live.content,
    was: written.was.content,
  });

  const changesPicture = written.isDrawn || (written.picture?.id ?? null) !== written.was.pictureId;
  const picture = changesPicture ? written.picture : same.picture;

  return {
    ...same,
    conflicts,
    content,
    isChanged:
      written.isDrawn ||
      (picture?.id ?? null) !== (live.picture?.id ?? null) ||
      !isSameContent(content, live.content),
    isDrawn: written.isDrawn,
    picture,
  };
}

function viewOwn(key: string, { content, isDrawn, kind, picture, was }: ScreenDraft): ScreenView {
  return {
    conflicts: [],
    content,
    isChanged: true,
    isDrawn,
    isGone: was !== null,
    key,
    kind,
    live: null,
    picture,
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
      list: ideas.map((idea, from) => ({ ...idea, from, key: `${from}` })),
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
