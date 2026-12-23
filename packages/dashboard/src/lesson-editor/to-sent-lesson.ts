import { type LessonDraft as SentLesson } from "@zoonk/core/brands/courses/lesson-draft-contract";
import { isSameContent } from "@zoonk/core/brands/courses/merge-content";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { type Lesson, areIdeasChanged } from "./draft-checks";
import { type LessonDraft } from "./draft-schema";
import { type ScreenView, showsIdeas, viewIdeas, viewQuestions, viewScreens } from "./draft-views";
import { cleanContent } from "./layout";
import { readPracticeBlocks } from "./practice-layout";
import { readScreenBlocks } from "./screen-layout";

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

function toSentScreen(view: ScreenView, ideaCount: number): SentScreen {
  const { isDrawn, kind, live, picture } = view;
  const isRecap = showsIdeas(view, ideaCount);

  const content = isRecap
    ? {}
    : withPictureWords(
        cleanContent(view.content, readScreenBlocks({ content: view.content, kind })),
      );

  const { image } = content;
  const alt = isJsonObject(image) && typeof image.alt === "string" ? image.alt : "";

  const shown = {
    ...(isDrawn && { draw: { alt, prompt: alt } }),
    pictureId: isDrawn ? null : (picture?.id ?? null),
  };

  if (!live) {
    return { content, kind, ...shown };
  }

  return view.isChanged && !isRecap
    ? {
        edit: {
          ...shown,
          content,
          was: { content: live.content, pictureId: live.picture?.id ?? null },
        },
        id: live.id,
      }
    : { id: live.id };
}

function toSentIdeas(draft: LessonDraft, lesson: Lesson, isRecapNew: boolean): SentLesson["ideas"] {
  const { isTheirs, list } = viewIdeas({ draft, ideas: lesson.ideas });

  if (list.length === 0 || (!isRecapNew && !areIdeasChanged(draft, lesson.ideas))) {
    return undefined;
  }

  return {
    list: list.map(({ from, label, text }) => ({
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
  const ideaCount = viewIdeas({ draft, ideas: lesson.ideas }).list.length;
  const kept = new Set(views.flatMap((view) => view.live?.id ?? []));

  const changed = new Set(
    views.flatMap((view) => (view.live && view.isChanged ? [view.live.id] : [])),
  );

  const answers = screens
    .filter((screen) => kept.has(screen.id) && !changed.has(screen.id))
    .flatMap((screen) => screen.savedAnswers)
    .flatMap((answer) => {
      const text = draft.answers[answer.id]?.text.trim();

      return text && text !== answer.text
        ? [{ id: answer.id, kind: answer.asked.kind, text, was: answer.text }]
        : [];
    });

  const isRecapNew = views.some((view) => !view.live && showsIdeas(view, ideaCount));

  return {
    answers,
    ideas: toSentIdeas(draft, lesson, isRecapNew),
    lessonId: id,
    questions: [
      ...viewQuestions({ draft, questions }).flatMap((view) => {
        const content = cleanContent(view.content, readPracticeBlocks(view));

        if (!view.isChanged) {
          return [];
        }

        return view.live
          ? [{ content, id: view.live.id, was: view.live.content }]
          : [{ content: toNewQuestion(content) }];
      }),
      ...questions.flatMap((question) => {
        const written = draft.questions[question.id];

        return written?.isDeleted && written.was && isSameContent(written.was, question.content)
          ? [{ id: question.id, isDeleted: true as const, was: question.content }]
          : [];
      }),
    ],
    requestKey,
    screens: {
      deleted: screens
        .filter((screen) => !kept.has(screen.id))
        .map((screen) => ({ id: screen.id, was: screen.content })),
      list: views.map((view) => toSentScreen(view, ideaCount)),
      seen: screens.map((screen) => screen.id),
    },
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
