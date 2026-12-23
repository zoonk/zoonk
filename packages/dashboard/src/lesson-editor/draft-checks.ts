import {
  type BrandLessonDetail,
  type LessonIdea,
  type LessonScreen,
} from "@zoonk/core/brands/courses/get-brand-lesson";
import { type StepKind } from "@zoonk/db/enums";
import { isJsonObject } from "@zoonk/utils/json";
import { type LessonDraft } from "./draft-schema";
import { type ScreenView, showsIdeas, viewIdeas, viewQuestions, viewScreens } from "./draft-views";
import { type Missing, findMissing } from "./layout";
import { readPracticeBlocks } from "./practice-layout";
import { readScreenBlocks } from "./screen-layout";

export function areIdeasChanged(draft: LessonDraft, ideas: readonly LessonIdea[]): boolean {
  const { list } = viewIdeas({ draft, ideas });

  return (
    JSON.stringify(list.map(({ label, text }) => ({ label: label.trim(), text: text.trim() }))) !==
    JSON.stringify(ideas)
  );
}

export type Lesson = Pick<BrandLessonDetail, "id" | "ideas" | "questions" | "screens" | "writing">;

function isListChanged(draft: LessonDraft, screens: readonly LessonScreen[]): boolean {
  const views = viewScreens({ draft, screens });

  return (
    views.length !== screens.length ||
    views.some((view, index) => view.live?.id !== screens[index]?.id)
  );
}

export function isChanged(draft: LessonDraft, lesson: Lesson): boolean {
  const { ideas, questions, screens } = lesson;

  return (
    isListChanged(draft, screens) ||
    viewScreens({ draft, screens }).some((view) => view.isChanged) ||
    areIdeasChanged(draft, ideas) ||
    viewQuestions({ draft, questions }).some((view) => view.isChanged) ||
    viewQuestions({ draft, questions }).filter((view) => view.live).length !== questions.length ||
    Object.values(draft.answers).some(({ text, was }) => text.trim() !== "" && text.trim() !== was)
  );
}

export type LessonMissing =
  | { key: string; kind: "ideas"; missing: Missing }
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
        isNew && (findMissing(readScreenBlocks({ content, kind })) ?? findPictureMissing(view));

      return missing ? [{ key, kind: "screen", missing }] : [];
    },
  );

  return first ?? null;
}

function findPracticeMissing(draft: LessonDraft, { questions }: Lesson): LessonMissing | null {
  const [first] = viewQuestions({ draft, questions }).flatMap((view): LessonMissing[] => {
    const missing = view.isChanged && findMissing(readPracticeBlocks(view));
    return missing ? [{ key: view.key, kind: "practice", missing }] : [];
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
