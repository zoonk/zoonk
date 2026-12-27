import {
  type BrandLessonDetail,
  type LessonScreen,
} from "@zoonk/core/brands/courses/get-brand-lesson";
import { type LessonDraft as SentLesson } from "@zoonk/core/brands/courses/lesson-draft-contract";
import {
  type AskedFor,
  type SavedAnswer,
  toAnswerKey,
} from "@zoonk/core/brands/courses/saved-answer";
import { type AnswerDraft, type LessonDraft } from "./draft-schema";
import { type QuestionView, findLive } from "./draft-views";

/** What people get back on a screen or a practice question, as this person has it. */
export type AnswerView = {
  asked: AskedFor;
  isChanged: boolean;
  /** They're writing what it answers too. */
  isNew: boolean;
  key: string;
  /** What it says now, for someone else's newer words beside mine. */
  live: string | null;
  text: string;
  theirs?: string;
};

/** Where answers are: a screen or a practice question, by what it goes by. */
export type AnswerPlace = {
  id: string;
  live: readonly SavedAnswer[];
  /** Its words change, so what a model answered about the old ones goes. */
  willChange: boolean;
};

const SUGGESTIONS = ["simpler", "deeper", "example"] as const;

function isSameAsked(left: AskedFor, right: AskedFor): boolean {
  return toAnswerKey("", left) === toAnswerKey("", right);
}

function findDrafts(draft: LessonDraft, { id }: AnswerPlace) {
  return Object.entries(draft.answers).filter(([, { placeId }]) => placeId === id);
}

function isAdded({ asked, text, was }: AnswerDraft, live: readonly SavedAnswer[]): boolean {
  const saved = live.find((answer) => isSameAsked(answer.asked, asked));
  return asked.kind === "answer" && (!saved || (was === null && text !== saved.text));
}

function toView(
  { asked, id, live }: { asked: AskedFor; id: string; live?: SavedAnswer },
  [key, written]: [string, AnswerDraft] | [],
): AnswerView {
  const now = live?.text ?? null;
  const text = written?.text ?? now ?? "";
  const isTheirs = written && written.was !== now && text !== (now ?? "");

  return {
    asked,
    isChanged: text !== (now ?? ""),
    isNew: false,
    key: key ?? toAnswerKey(id, asked),
    live: now,
    text,
    ...(isTheirs && { theirs: now ?? "" }),
  };
}

/**
 * The buddy's three answers first, each with its place once `withBlanks`, then what people read after
 * a wrong answer they typed.
 */
export function viewAnswers({
  draft,
  place,
  withBlanks,
}: {
  draft: LessonDraft;
  place: AnswerPlace;
  withBlanks: boolean;
}): AnswerView[] {
  const { id, live, willChange } = place;
  const all = findDrafts(draft, place);
  // "5" on the way to "50" is still their new one, whatever's already saved for "5".
  const added = all.filter(([, entry]) => isAdded(entry, live));
  const drafts = all.filter((entry) => !added.includes(entry));
  const find = (asked: AskedFor) => drafts.find(([, entry]) => isSameAsked(entry.asked, asked));

  const stays = (asked: AskedFor) =>
    live.find((answer) => isSameAsked(answer.asked, asked) && (answer.isOwn || !willChange));

  const buddy = SUGGESTIONS.flatMap((suggestion) => {
    const asked = { kind: "buddy" as const, suggestion };
    const [written, answer] = [find(asked), stays(asked)];

    return written || answer || withBlanks
      ? [toView({ asked, id, live: answer }, written ?? [])]
      : [];
  });

  const explained = live.flatMap(({ asked }) => {
    const [written, answer] = [find(asked), stays(asked)];

    return asked.kind === "answer" && (written || answer)
      ? [toView({ asked, id, live: answer }, written ?? [])]
      : [];
  });

  return [
    ...buddy,
    ...explained,
    ...added.map((entry) => ({ ...toView({ asked: entry[1].asked, id }, entry), isNew: true })),
  ];
}

export function writeAnswer(
  draft: LessonDraft,
  { place, view: { asked, key, live } }: { place: AnswerPlace; view: AnswerView },
  change: { text?: string; words?: string },
): LessonDraft {
  const before = draft.answers[key];
  const was = before ? before.was : live;

  return {
    ...draft,
    answers: {
      ...draft.answers,
      [key]: {
        asked: change.words === undefined ? asked : { kind: "answer", words: change.words },
        placeId: place.id,
        text: change.text ?? before?.text ?? live ?? "",
        was,
      },
    },
  };
}

/** Takes one out: one they added goes at once, and one that's live once they publish. */
export function deleteAnswer(
  draft: LessonDraft,
  { place, view }: { place: AnswerPlace; view: AnswerView },
): LessonDraft {
  if (view.live !== null) {
    return writeAnswer(draft, { place, view }, { text: "" });
  }

  const { [view.key]: _own, ...answers } = draft.answers;
  return { ...draft, answers };
}

export function addExplanation(draft: LessonDraft, placeId: string): LessonDraft {
  const added: AnswerDraft = { asked: { kind: "answer", words: "" }, placeId, text: "", was: null };
  return { ...draft, answers: { ...draft.answers, [crypto.randomUUID()]: added } };
}

type Lesson = Pick<BrandLessonDetail, "questions" | "screens">;

function toSaid({ asked, text }: Pick<AnswerDraft, "asked" | "text">) {
  const trimmed = text.trim();

  return {
    asked: asked.kind === "answer" ? { ...asked, words: asked.words.trim() } : asked,
    text: trimmed,
  };
}

/** Whether an answer they're adding has only one of its two sides. */
export function isHalfWritten({ asked, text, was }: AnswerDraft): boolean {
  return (
    asked.kind === "answer" && was === null && (asked.words.trim() === "") !== (text.trim() === "")
  );
}

function findPlace(
  { questions, screens }: Lesson,
  placeId: string,
): LessonScreen | Lesson["questions"][number] | undefined {
  return findLive(screens, placeId) ?? findLive(questions, placeId);
}

/** What changed of what people get back, on screens and questions that are live already. */
export function toSentAnswers(
  draft: LessonDraft,
  lesson: Lesson,
): NonNullable<SentLesson["answers"]> {
  return Object.values(draft.answers).flatMap((entry) => {
    const place = findPlace(lesson, entry.placeId);
    const { asked, text } = toSaid(entry);

    if (!place || (asked.kind === "answer" && asked.words === "")) {
      return [];
    }

    const was = place.savedAnswers.find((answer) => isSameAsked(answer.asked, asked))?.text ?? null;

    return (text || null) === was ? [] : [{ asked, placeId: place.key, text: text || null, was }];
  });
}

/** The same for a screen they're adding, which has no id to send yet. */
export function toAddedAnswers(draft: LessonDraft, key: string) {
  return Object.values(draft.answers)
    .filter(({ placeId }) => placeId === key)
    .map((entry) => toSaid(entry))
    .filter(({ asked, text }) => text !== "" && (asked.kind === "buddy" || asked.words !== ""));
}

export function toQuestionPlace({ isChanged, key, live }: QuestionView): AnswerPlace {
  return { id: key, live: live?.savedAnswers ?? [], willChange: isChanged };
}

export function toScreenPlace({
  hasNewWords,
  key,
  live,
}: {
  hasNewWords: boolean;
  key: string;
  live: LessonScreen | null;
}): AnswerPlace {
  return { id: key, live: live?.savedAnswers ?? [], willChange: hasNewWords };
}
