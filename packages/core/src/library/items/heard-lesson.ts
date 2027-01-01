import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type LessonPictureRequest } from "@zoonk/ai/tasks/schools/heard-questions-schema";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { CURRENT_STEPS } from "../lessons/lesson-versions";
import { PICTURED_LESSON } from "../media/lesson-images";
import { safeParseStepContent } from "../steps/contract/step-contract";
import { type HeardPicture, parseItemContent } from "./item-content";

/** Children who don't read yet. */
export const HEARD_STAGE = "firstReaders";

/** A lesson of everyone's that children who don't read yet can hear, as its questions are written from. */
const HEARD_LESSON = {
  contentStatus: "completed",
  organizationId: { isNull: true },
  ownerId: { isNull: true },
  setAsideAt: { isNull: true },
  stage: HEARD_STAGE,
  visibility: "public",
} as const;

/** The one that teaches the skill, or any of these. Null with none written yet. */
export async function findHeardLesson({
  lessonIds = [],
  skillId,
}: {
  lessonIds?: readonly string[];
  skillId: string;
}): Promise<string | null> {
  const own = await db.query.lessons.findFirst({
    columns: { id: true },
    orderBy: { id: "asc" },
    where: { ...HEARD_LESSON, skills: { skillId } },
  });

  const other =
    own ??
    (await db.query.lessons.findFirst({
      columns: { id: true },
      orderBy: { id: "asc" },
      where: { ...HEARD_LESSON, id: { in: [...lessonIds] } },
    }));

  return other?.id ?? null;
}

/** How many of a skill's questions somebody put in the bank from then on. */
export async function countHeardSince({
  since,
  skillId,
}: {
  since: Date;
  skillId: string;
}): Promise<number> {
  const rows = await db.query.items.findMany({
    columns: { id: true },
    where: { createdAt: { gte: since }, retiredAt: { isNull: true }, skillId, stage: HEARD_STAGE },
  });

  return rows.length;
}

/** What its questions are written from, and drawn like. */
export async function readHeardLesson(lessonId: string) {
  return db.query.lessons
    .findFirst({
      ...PICTURED_LESSON,
      where: { id: lessonId },
      with: {
        ...PICTURED_LESSON.with,
        steps: {
          columns: { content: true, id: true, itemId: true, kind: true, mediaAssetId: true },
          orderBy: { position: "asc" },
          where: CURRENT_STEPS,
          with: { optionPictures: { columns: { mediaAssetId: true, optionId: true } } },
        },
      },
    })
    .then(foundRow);
}

type LessonRow = Awaited<ReturnType<typeof readHeardLesson>>;
type StepRow = LessonRow["steps"][number];
export type DrawnPicture = LessonPictureRequest & { assetId: string };

function readPicture(
  picture: { alt: string; counted?: HeardPicture["counted"]; prompt: string } | undefined,
  assetId: string | null | undefined,
): DrawnPicture[] {
  return picture && assetId
    ? [{ alt: picture.alt, assetId, counted: picture.counted ?? null, prompt: picture.prompt }]
    : [];
}

/** Every picture of a screen that's drawn. */
function listStepPictures({ content, kind, mediaAssetId, optionPictures }: StepRow) {
  if (kind === "explanation") {
    return readPicture(safeParseStepContent(kind, content).data?.image, mediaAssetId);
  }

  const check = kind === "check" ? safeParseStepContent(kind, content).data : null;

  return [
    ...readPicture(check?.image, mediaAssetId),
    ...(check?.options ?? []).flatMap(({ id, picture }) =>
      readPicture(picture, optionPictures.find(({ optionId }) => optionId === id)?.mediaAssetId),
    ),
  ];
}

/** Each once: a lesson shows the same thing on several screens. */
export function listLessonPictures({ steps }: LessonRow): DrawnPicture[] {
  const all = steps.flatMap((step) => listStepPictures(step));
  return [...new Map(all.map((picture) => [picture.assetId, picture])).values()];
}

function fillFromStep(question: unknown, step: StepRow): object | null {
  const { content, format } = parseItemContent({ content: question, format: "multipleChoice" });

  if (format !== "multipleChoice" || !content.heard || step.kind !== "check") {
    return null;
  }

  const options = safeParseStepContent("check", step.content).data?.options ?? [];

  const findAnswer = (text: string) => {
    const option = options.find((one) => one.text === text);
    return step.optionPictures.find(({ optionId }) => optionId === option?.id)?.mediaAssetId;
  };

  const { picture } = content.heard;

  return {
    ...content,
    heard: { ...content.heard, picture: picture && { ...picture, assetId: step.mediaAssetId } },
    options: content.options.map((option) =>
      option.picture
        ? { ...option, picture: { ...option.picture, assetId: findAnswer(option.text) ?? null } }
        : option,
    ),
  };
}

/**
 * Internal workflow bridge: the questions of a lesson that's heard are in the bank from when it's saved, and can be
 * asked from when their pictures are drawn, which is here. A picture drawn again is theirs too.
 */
export async function linkHeardPictures(lessonId: string): Promise<boolean> {
  const isHeard = await db.query.lessons.findFirst({
    columns: { id: true },
    where: { id: lessonId, stage: HEARD_STAGE },
  });

  if (!isHeard) {
    return false;
  }

  const { steps } = await readHeardLesson(lessonId);

  const items = await db.query.items.findMany({
    columns: { content: true, id: true },
    where: { format: "multipleChoice", id: { in: steps.flatMap(({ itemId }) => itemId ?? []) } },
  });

  await Promise.all(
    items.map(async ({ content, id }) => {
      const step = steps.find(({ itemId }) => itemId === id);
      const filled = step && fillFromStep(content, step);

      if (filled && !isDeepStrictEqual(filled, content)) {
        await db.update(tables.items).set({ content: filled }).where(eq(tables.items.id, id));
      }
    }),
  );

  return true;
}
