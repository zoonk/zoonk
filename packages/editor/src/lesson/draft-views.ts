import {
  type LessonIdea,
  type LessonScreen,
  type PracticeQuestion,
} from "@zoonk/core/brands/courses/get-brand-lesson";
import { isSameContent, mergeContent } from "@zoonk/core/brands/courses/merge-content";
import { mergeOrder } from "@zoonk/core/brands/courses/merge-order";
import { areAnswersSame, isAsSeen } from "@zoonk/core/brands/courses/seen-screen";
import { type StepKind } from "@zoonk/db/enums";
import { type JsonObject } from "@zoonk/utils/json";
import { type DraftIdea, type LessonDraft, type ScreenDraft } from "./draft-schema";

/** A screen as this person has it: the lesson's own, with what they wrote over it. */
export type ScreenView = {
  beside: LessonScreen["beside"];
  /** Lines someone else changed too, meanwhile. This person's stay in `content`. */
  conflicts: string[][];
  content: JsonObject;
  /** They deleted it, and it came back since someone else changed it after. */
  isBack: boolean;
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
  /** They deleted it, and it came back since someone else changed it after. */
  isBack: boolean;
  isChanged: boolean;
  isGone: boolean;
  key: string;
  live: PracticeQuestion | null;
};

type Named = Pick<LessonScreen, "earlierIds" | "id">;

export function namesOf({ earlierIds, id }: Named): string[] {
  return [id, ...earlierIds];
}

/** A screen or a question as it's live, by any id it had. */
export function findLive<Row extends Named>(rows: readonly Row[], key: string): Row | undefined {
  return rows.find((row) => namesOf(row).includes(key));
}

/** The answers the company wrote, which a deletion takes along. */
export function toOwnAnswers({ savedAnswers }: Pick<LessonScreen, "savedAnswers">) {
  return savedAnswers.flatMap(({ asked, isOwn, text }) => (isOwn ? [{ asked, text }] : []));
}

/** All someone sees of a screen. */
export function toSeen(live: LessonScreen) {
  return {
    answers: toOwnAnswers(live),
    beside: live.beside,
    content: live.content,
    pictureId: live.picture?.id ?? null,
  };
}

function toPicture(live: LessonScreen): ScreenView["picture"] {
  return live.picture && { id: live.picture.id, url: live.picture.url };
}

type Written = Omit<ScreenDraft, "was"> & { was: NonNullable<ScreenDraft["was"]> };

/** Each part is whoever changed it; one both changed stays mine, and is told. */
function mergeBeside({ beside, was }: Written, theirs: LessonScreen["beside"]) {
  const before = was.beside;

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

function mergePicture({ isDrawn, picture, was }: Written, live: LessonScreen) {
  const before = was.pictureId ? { id: was.pictureId } : null;
  const isMine = isDrawn || !isSamePicture(picture, before);

  return {
    isTheirs:
      isMine && !isSamePicture(before, live.picture) && !isSamePicture(picture, live.picture),
    picture: isMine ? picture : toPicture(live),
  };
}

/** What they wrote over a screen, or over one of theirs that went live without them hearing of it. */
function toWritten(written: ScreenDraft): Written | null {
  const { content, isDrawn, sent, was } = written;

  if (was || !sent) {
    return was && { ...written, was };
  }

  // Its picture was drawn as it went live.
  const isDrawnAlready =
    isDrawn && isSameContent({ of: content.image ?? null }, { of: sent.content.image ?? null });

  return { ...written, isDrawn: isDrawn && !isDrawnAlready, was: sent };
}

function viewLive(live: LessonScreen, draft: LessonDraft): ScreenView {
  const [draftOfIt] = namesOf(live).flatMap((name) => draft.screens[name] ?? []);
  const written = draftOfIt ? toWritten(draftOfIt) : null;

  const same = {
    beside: live.beside,
    conflicts: [],
    content: live.content,
    hasNewWords: false,
    isBack: false,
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

  if (!written) {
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
    isBack: false,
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

type Lists = { draft: LessonDraft; screens: readonly LessonScreen[] };

/** Screens they deleted that someone else changed since, by the ids they have now. */
function findBack({ draft: { order }, screens }: Lists): ReadonlySet<string> {
  return new Set(
    Object.entries(order?.deleted ?? {}).flatMap(([name, was]) => {
      const live = findLive(screens, name);
      return live && !isAsSeen(toSeen(live), was) ? [live.id] : [];
    }),
  );
}

function mergeLists({ draft, keeps = "mine", screens }: Lists & { keeps?: "mine" | "theirs" }) {
  const { order } = draft;
  const back = findBack({ draft, screens });
  const toName = (key: string) => findLive(screens, key)?.id ?? key;
  // One someone else deleted while this person wrote in it is theirs to add again.
  const isOwn = (name: string) => !findLive(screens, name) && draft.screens[name] !== undefined;
  const live = screens.map(({ id }) => id);

  const merged = mergeOrder({
    base: (order?.base ?? live)
      .map((key) => toName(key))
      .filter((name) => !back.has(name) && !isOwn(name)),
    keeps,
    mine: (order?.keys ?? live).map((key) => toName(key)),
    theirs: live,
  });

  const placed = new Set(merged.order);
  const orphans = Object.keys(draft.screens).filter((key) => isOwn(key) && !placed.has(key));

  return { back, isConflict: merged.isConflict, names: [...merged.order, ...orphans] };
}

/** The list in someone else's order, with what this person added and without what they deleted. */
export function listInTheirOrder(lists: Lists): string[] {
  return mergeLists({ ...lists, keeps: "theirs" }).names;
}

/** Someone else moved the screens this person moved, each another way. */
export function isOrderTheirs(lists: Lists): boolean {
  return mergeLists(lists).isConflict;
}

/**
 * The lesson's screens as this person has them. A colleague's own changes to the list stay in it:
 * their order, once this person moved nothing, one they added where they put it, and one they
 * deleted only while this person wrote in it. A screen this person deleted comes back once a
 * colleague changes it.
 */
export function viewScreens({ draft, screens }: Lists): ScreenView[] {
  const { back, names } = mergeLists({ draft, screens });

  return names.flatMap((name) => {
    const live = screens.find(({ id }) => id === name);
    const written = draft.screens[name];

    if (live) {
      return [{ ...viewLive(live, draft), isBack: back.has(live.id) }];
    }

    return written ? [viewOwn(name, written)] : [];
  });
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
    const [written] = namesOf(question).flatMap((name) => draft.questions[name] ?? []);
    const was = written?.was ?? written?.sent;

    const base = {
      conflicts: [],
      content,
      format,
      isBack: false,
      isChanged: false,
      isGone: false,
      key: id,
      live: question,
    };

    if (!written || !was) {
      return [base];
    }

    if (written.isDeleted) {
      const isSame =
        isSameContent(was, content) && areAnswersSame(written.wasAnswers, toOwnAnswers(question));

      return isSame ? [] : [{ ...base, isBack: true }];
    }

    const merged = mergeContent({ mine: written.content, theirs: content, was });
    return [{ ...base, ...merged, isChanged: !isSameContent(merged.content, content) }];
  });

  const own = Object.entries(draft.questions).flatMap(([key, { content, isDeleted, was }]) =>
    isDeleted || findLive(questions, key)
      ? []
      : [
          {
            conflicts: [],
            content,
            format: "multipleChoice",
            isBack: false,
            isChanged: true,
            isGone: was !== null,
            key,
            live: null,
          },
        ],
  );

  return [...live, ...own];
}

/** Questions this person adds, changes or deletes once they publish. */
export function countChangedQuestions(lists: Parameters<typeof viewQuestions>[0]): number {
  const views = viewQuestions(lists);
  const changed = views.filter((view) => view.isChanged).length;
  const deleted = lists.questions.length - views.filter((view) => view.live).length;
  return changed + deleted;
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
