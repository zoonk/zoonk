import {
  type BrandLessonDetail,
  type LessonIdea,
  type LessonScreen,
} from "@zoonk/core/brands/courses/get-brand-lesson";
import { type StepKind } from "@zoonk/db/enums";
import { isJsonObject } from "@zoonk/utils/json";
import { isHalfWritten, toSentAnswers } from "./draft-answers";
import { type LessonDraft } from "./draft-schema";
import {
  type ScreenView,
  countChangedQuestions,
  namesOf,
  showsIdeas,
  viewIdeas,
  viewQuestions,
  viewScreens,
} from "./draft-views";
import { type Missing, findMissing } from "./layout";
import { readPracticeBlocks } from "./practice-layout";
import { readScreenBlocks } from "./screen-layout";

export function areIdeasChanged(draft: LessonDraft, ideas: readonly LessonIdea[]): boolean {
  const { list } = viewIdeas({ draft, ideas });

  return (
    JSON.stringify(
      list.map(({ about, label, text }) => [about.trim(), label.trim(), text.trim()]),
    ) !== JSON.stringify(ideas.map(({ about, label, text }) => [about ?? "", label, text]))
  );
}

export type Lesson = Pick<
  BrandLessonDetail,
  "id" | "ideas" | "questions" | "screens" | "topics" | "writing"
>;

/** What review calls what the lesson teaches, where they wrote another name. */
export function toSentTopics(draft: LessonDraft, { topics }: Lesson) {
  return topics.flatMap(({ id, name }) => {
    const text = draft.topics[id]?.text.trim();
    return text && text !== name ? [{ id, text, was: name }] : [];
  });
}

/** What the buddy drew that they took out and that's still there, on a screen that stays. */
export function toDeletedDrawings(draft: LessonDraft, { screens }: Lesson): string[] {
  const there = new Set(
    viewScreens({ draft, screens }).flatMap(({ live }) => live?.drawings.map(({ id }) => id) ?? []),
  );

  return draft.deletedDrawings.filter((id) => there.has(id));
}

/** Whether the ideas they wrote go live: whole, or on a screen that asks for what's missing. */
export function hasNewIdeas(draft: LessonDraft, { ideas, screens }: Lesson): boolean {
  const { list } = viewIdeas({ draft, ideas });
  const isWhole = list.every(({ label, text }) => label.trim() && text.trim());

  return (
    areIdeasChanged(draft, ideas) &&
    (isWhole || viewScreens({ draft, screens }).some((view) => showsIdeas(view, list.length)))
  );
}

function isListChanged(draft: LessonDraft, screens: readonly LessonScreen[]): boolean {
  const views = viewScreens({ draft, screens });

  return (
    views.length !== screens.length ||
    views.some((view, index) => view.live?.id !== screens[index]?.id)
  );
}

export function isChanged(draft: LessonDraft, lesson: Lesson): boolean {
  const { questions, screens } = lesson;

  return (
    isListChanged(draft, screens) ||
    viewScreens({ draft, screens }).some((view) => view.isChanged) ||
    hasNewIdeas(draft, lesson) ||
    countChangedQuestions({ draft, questions }) > 0 ||
    toSentAnswers(draft, lesson).length > 0 ||
    Object.values(draft.answers).some((answer) => isHalfWritten(answer)) ||
    toSentTopics(draft, lesson).length > 0 ||
    toDeletedDrawings(draft, lesson).length > 0
  );
}

export type LessonMissing =
  | { key: string; kind: "ideas"; missing: Missing }
  | { answer: string; key: string; kind: "answers" }
  | { kind: "question" }
  | { key: string; kind: "practice" | "screen"; missing: Missing };

const ASKING: ReadonlySet<StepKind> = new Set(["activity", "check", "typedAnswer"]);

/** People see an idea's short name before the lesson, and the idea itself as it closes. */
function findIdeaMissing(draft: LessonDraft, lesson: Lesson): Missing | null {
  const { list } = viewIdeas({ draft, ideas: lesson.ideas });
  const blank = list.find(({ label, text }) => !label.trim() || !text.trim());

  return blank && areIdeasChanged(draft, lesson.ideas)
    ? { kind: "text", path: [blank.key, blank.label.trim() ? "text" : "label"] }
    : null;
}

/** Someone who types a wrong answer needs to be told why, and an explanation needs its answer. */
function findAnswerMissing(draft: LessonDraft, names: readonly string[]): string | undefined {
  return Object.entries(draft.answers).find(
    ([, answer]) => names.includes(answer.placeId) && isHalfWritten(answer),
  )?.[0];
}

function findScreenMissing(draft: LessonDraft, lesson: Lesson): LessonMissing | null {
  const ideaCount = viewIdeas({ draft, ideas: lesson.ideas }).list.length;
  const ideaMissing = findIdeaMissing(draft, lesson);

  const [first] = viewScreens({ draft, screens: lesson.screens }).flatMap(
    (view): LessonMissing[] => {
      const { content, isChanged: isNew, key, kind } = view;

      if (showsIdeas(view, ideaCount)) {
        return ideaMissing ? [{ key, kind: "ideas", missing: ideaMissing }] : [];
      }

      const missing =
        isNew &&
        (findMissing(readScreenBlocks({ content, kind }), view.live?.content) ??
          findPictureMissing(view));

      const answer = findAnswerMissing(draft, view.live ? namesOf(view.live) : [key]);

      return [
        ...(missing ? [{ key, kind: "screen" as const, missing }] : []),
        ...(answer ? [{ answer, key, kind: "answers" as const }] : []),
      ];
    },
  );

  return first ?? null;
}

function findPracticeMissing(draft: LessonDraft, { questions }: Lesson): LessonMissing | null {
  const [first] = viewQuestions({ draft, questions }).flatMap((view): LessonMissing[] => {
    const { isChanged: isNew, key, live } = view;
    const missing = isNew && findMissing(readPracticeBlocks(view), live?.content);
    const answer = findAnswerMissing(draft, live ? namesOf(live) : [key]);

    return [
      ...(missing ? [{ key, kind: "practice" as const, missing }] : []),
      ...(answer ? [{ answer, key, kind: "answers" as const }] : []),
    ];
  });

  return first ?? null;
}

/** The first thing that keeps the lesson from going live, from its top. */
export function findLessonMissing(draft: LessonDraft, lesson: Lesson): LessonMissing | null {
  const isNew = lesson.screens.length === 0;
  const asks = viewScreens({ draft, screens: lesson.screens }).some(({ kind }) => ASKING.has(kind));

  return (
    findScreenMissing(draft, lesson) ??
    (isNew && !asks ? { kind: "question" } : null) ??
    findPracticeMissing(draft, lesson)
  );
}

/** A picture says in words what it shows, for people who can't see it. */
function findPictureMissing({ content }: Pick<ScreenView, "content">): Missing | null {
  const { image } = content;
  const says = isJsonObject(image) && typeof image.alt === "string" ? image.alt.trim() : null;
  return says === "" ? { kind: "text", path: ["image", "alt"] } : null;
}
