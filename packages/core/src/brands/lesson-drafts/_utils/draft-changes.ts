import "server-only";
import { isDeepStrictEqual } from "node:util";
import { withoutBold } from "@zoonk/utils/bold-parts";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { toOriginId } from "../../../content-fixes/_utils/origin-id";
import { type LessonDraft } from "../draft-contract";
import { type WrittenScreen, toWrittenScreens } from "../to-screens";
import { type PageLesson } from "./find-page-lesson";

type LiveStep = PageLesson["steps"][number];

type Picture = { alt: string; prompt: string };

const readContent = (step: LiveStep | undefined): JsonObject =>
  isJsonObject(step?.content) ? step.content : {};

/** What the live picture was asked for by, which tells the change engine it's the same one. */
function readPrompt(holder: unknown, field: "image" | "picture"): string | null {
  const picture = isJsonObject(holder) ? holder[field] : null;
  return isJsonObject(picture) && typeof picture.prompt === "string" ? picture.prompt : null;
}

function toOptions(
  options: readonly { id: string; picture?: Picture }[],
  { live, optionPictures }: { live?: LiveStep; optionPictures: Record<string, string> },
) {
  const before = readContent(live).options;

  return options.map((option) => {
    const { picture } = option;
    const pictureId = optionPictures[option.id];

    if (!picture || !pictureId) {
      return option;
    }

    const isLive = live?.optionPictures.some(
      (row) => row.optionId === option.id && row.mediaAssetId === pictureId,
    );

    const was = Array.isArray(before)
      ? before.find((row) => isJsonObject(row) && row.id === option.id)
      : null;

    return {
      ...option,
      picture: isLive
        ? { alt: picture.alt, prompt: readPrompt(was, "picture") ?? picture.alt }
        : { alt: picture.alt, attachment: pictureId },
    };
  });
}

/** A screen as the change engine takes it: its words, and the picture someone sent or the live one. */
function toEntry(
  { content, id, kind, optionPictures, pictureId }: WrittenScreen,
  live?: LiveStep,
): object {
  const name = live ? { id: live.id } : { key: id, kind };

  if (kind === "hook") {
    return {
      ...name,
      content: {
        ...content,
        ...("options" in content && {
          options: toOptions(content.options, { live, optionPictures }),
        }),
      },
    };
  }

  const { image, ...words } = content;

  if (!image || !pictureId) {
    return { ...name, content: words, ...(live?.mediaAssetId && { mediaAssetId: null }) };
  }

  return live?.mediaAssetId === pictureId
    ? {
        ...name,
        content: {
          ...words,
          image: { alt: image.alt, prompt: readPrompt(live.content, "image") ?? image.alt },
        },
      }
    : { ...name, attachment: { alt: image.alt, id: pictureId }, content: words };
}

/** What people read of it before they open it, in the lesson's own words. */
function toDescription({ screens, title }: LessonDraft): string {
  const [first] = screens;
  const line = first && ("question" in first ? first.question : first.text);
  return withoutBold(line ?? "").trim() || title.trim();
}

/** Adds the lesson to the page: a course of one lesson, which nobody reads as a course. */
export function toNewLesson(draft: LessonDraft): object {
  const { kind, language, problemId, productId } = draft;
  const title = draft.title.trim();
  const description = toDescription(draft);

  const lesson = {
    description,
    screens: toWrittenScreens(draft).map((row) => toEntry(row)),
    title,
  };

  return {
    create: {
      chapters: [{ description, lessons: [lesson], title }],
      description,
      kind,
      language,
      ...(problemId && { problemId }),
      ...(productId && { productId }),
      title,
    },
    model: "Course",
  };
}

/** The live lesson with what the draft says instead. Screens nobody touched stay the rows they are. */
export function toLessonEdits({
  draft,
  lesson,
}: {
  draft: LessonDraft;
  lesson: PageLesson;
}): object[] {
  const { course, draft: live, id, steps, version } = lesson;
  const title = draft.title.trim();
  const written = toWrittenScreens(draft);
  const before = live ? toWrittenScreens(live) : [];

  const screens = written.map((screen) => {
    const step = steps.find((row) => toOriginId(row) === screen.id);
    const was = before.find((row) => row.id === screen.id);
    return step && was && isDeepStrictEqual(was, screen) ? { id: step.id } : toEntry(screen, step);
  });

  const isSameList =
    screens.length === steps.length &&
    screens.every((entry, index) => isDeepStrictEqual(entry, { id: steps[index]?.id }));

  return [
    ...(isSameList ? [] : [{ id, model: "Lesson", setScreens: { screens, version } }]),
    ...(title === live?.title ? [] : [{ id, model: "Lesson", set: { title } }]),
    // One lesson and its course go by one name.
    ...(title === course.title || course.isSeries
      ? []
      : [{ id: course.id, model: "AcademyCourse", set: { title } }]),
  ];
}
