import { type LessonDraft as SentLesson } from "@zoonk/core/brands/courses/lesson-draft-contract";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { toAddedAnswers, toSentAnswers } from "./draft-answers";
import { type Lesson, hasNewIdeas, toDeletedDrawings, toSentTopics } from "./draft-checks";
import { type LessonDraft } from "./draft-schema";
import {
  type ScreenView,
  showsIdeas,
  toOwnAnswers,
  toSeen,
  viewIdeas,
  viewQuestions,
  viewScreens,
} from "./draft-views";
import { cleanContent } from "./layout";
import { readPracticeBlocks } from "./practice-layout";
import { readScreenBlocks } from "./screen-layout";

type SentQuestion = NonNullable<SentLesson["questions"]>[number];
type SentScreen = SentLesson["screens"]["list"][number];

/** What a picture shows is also what one of theirs was asked for with. */
function withPictureWords(content: JsonObject): JsonObject {
  const { image } = content;

  if (!isJsonObject(image) || typeof image.alt !== "string") {
    return content;
  }

  const alt = image.alt.trim();

  return {
    ...content,
    image: { ...image, alt, prompt: image.prompt === "" ? alt : (image.prompt ?? alt) },
  };
}

function toSentScreen({
  draft,
  ideaCount,
  view,
}: {
  draft: LessonDraft;
  ideaCount: number;
  view: ScreenView;
}): SentScreen {
  const { beside, isDrawn, key, kind, live, picture } = view;
  const isRecap = showsIdeas(view, ideaCount);

  const content = isRecap
    ? {}
    : withPictureWords(
        cleanContent(view.content, readScreenBlocks({ content: view.content, kind })),
      );

  const { image } = content;
  const alt = isJsonObject(image) && typeof image.alt === "string" ? image.alt : "";

  const shown = {
    beside,
    ...(isDrawn && { draw: { alt, prompt: alt } }),
    pictureId: isDrawn ? null : (picture?.id ?? null),
  };

  if (!live) {
    return { answers: toAddedAnswers(draft, key), content, key, kind, ...shown };
  }

  return view.isChanged && !isRecap
    ? {
        edit: {
          ...shown,
          content,
          was: { beside: live.beside, content: live.content, pictureId: live.picture?.id ?? null },
        },
        id: live.id,
      }
    : { id: live.id };
}

function toSentIdeas(draft: LessonDraft, lesson: Lesson, isRecapNew: boolean): SentLesson["ideas"] {
  const { isTheirs, list } = viewIdeas({ draft, ideas: lesson.ideas });

  if (list.length === 0 || (!isRecapNew && !hasNewIdeas(draft, lesson))) {
    return undefined;
  }

  return {
    list: list.map(({ about, from, label, text }) => ({
      about: about.trim() || null,
      ...(from !== undefined && !isTheirs && { from }),
      label: label.trim(),
      text: text.trim(),
    })),
    was: lesson.ideas,
  };
}

/** Everything this person wrote, with what each part says now, ready to publish in one press. */
export function toSentLesson({
  draft,
  lesson,
  requestKey,
}: {
  draft: LessonDraft;
  lesson: Lesson;
  requestKey: string;
}): SentLesson {
  const { id, questions, screens } = lesson;
  const views = viewScreens({ draft, screens });
  const asked = viewQuestions({ draft, questions });
  const ideaCount = viewIdeas({ draft, ideas: lesson.ideas }).list.length;
  const kept = new Set(views.flatMap((view) => view.live?.id ?? []));

  const isRecapNew = views.some((view) => !view.live && showsIdeas(view, ideaCount));

  return {
    answers: toSentAnswers(draft, lesson),
    deletedDrawings: toDeletedDrawings(draft, lesson),
    ideas: toSentIdeas(draft, lesson, isRecapNew),
    lessonId: id,
    questions: [
      ...asked.flatMap((view): SentQuestion[] => {
        const content = cleanContent(view.content, readPracticeBlocks(view));

        if (!view.isChanged) {
          return [];
        }

        return view.live
          ? [{ content, id: view.live.id, was: view.live.content }]
          : [{ content: toNewQuestion(content), key: view.key }];
      }),
      ...questions
        .filter((question) => !asked.some((view) => view.live?.id === question.id))
        .map((question) => ({
          id: question.id,
          isDeleted: true as const,
          was: { answers: toOwnAnswers(question), content: question.content },
        })),
    ],
    requestKey,
    screens: {
      deleted: screens
        .filter((screen) => !kept.has(screen.id))
        .map((screen) => ({ id: screen.id, was: toSeen(screen) })),
      list: views.map((view) => toSentScreen({ draft, ideaCount, view })),
      seen: screens.map((screen) => screen.id),
    },
    topics: toSentTopics(draft, lesson),
  };
}

/** A question of theirs that someone else deleted is asked again as a new one. */
function toNewQuestion({ context, options, question }: JsonObject): JsonObject {
  return {
    ...(typeof context === "string" && { context }),
    options: (Array.isArray(options) ? options : []).map((option) =>
      isJsonObject(option)
        ? {
            isCorrect: option.isCorrect ?? false,
            reason: option.reason ?? "",
            text: option.text ?? "",
          }
        : option,
    ),
    question: question ?? "",
  };
}
