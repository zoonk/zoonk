import "server-only";
import { type ContentFixUnit, prisma } from "@zoonk/db";
import { collectJsonStrings, isJsonObject } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { type StoredChange } from "../../../content-fixes/contract";
import { type BrandActor } from "../../_utils/brand-actor";
import { contentSeenBy } from "../../_utils/team-only";
import { readScreenTexts } from "./screen-lines";

export type ReviewPicture = { alt: string | null; url: string };

export type ReviewNames = {
  /** What the screen or the question says that an answer, an explanation or a drawing sits beside, by either's id. */
  beside: ReadonlyMap<string, string>;
  /** The pictures drawn for this change, by the key its screens ask for them with. */
  drawn?: ReadonlyMap<string, ReviewPicture>;
  /** What a course says under its title on the company's page. */
  lines: ReadonlyMap<string, string>;
  /** The lesson a practice question is about, by the question's id. */
  lessons: ReadonlyMap<string, string>;
  /** What a practice question asks, for a change that only names it. */
  questions: ReadonlyMap<string, unknown>;
  pictures: ReadonlyMap<string, ReviewPicture>;
  screens: ReadonlyMap<string, { mediaAssetId: string | null; position: number }>;
  titles: ReadonlyMap<string, string>;
};

function readQuestionText(content: unknown): string | null {
  const { question, statement } = isJsonObject(content) ? content : {};
  const asked = question ?? statement;
  return typeof asked === "string" ? asked : (readScreenTexts(content)[0] ?? null);
}

/** Every name and picture the changes refer to, read among the company's own rows only. */
export async function loadReviewNames({
  changes,
  organizationId,
  units,
  viewer,
}: {
  changes: readonly StoredChange[];
  organizationId: string;
  units: readonly { unit: ContentFixUnit; unitId: string }[];
  viewer: Pick<BrandActor, "seesTeam">;
}): Promise<ReviewNames> {
  const ids = [
    ...new Set([
      ...units.map(({ unitId }) => unitId),
      ...collectJsonStrings(changes).filter((text) => isUuid(text)),
    ]),
  ];

  const where = { id: { in: ids } };
  const own = { ...where, organizationId };
  const ownLesson = { lesson: { organizationId, ownerId: null, ...contentSeenBy(viewer) } };

  const [
    courses,
    chapters,
    lessons,
    products,
    documents,
    openings,
    problems,
    steps,
    pictures,
    items,
    sources,
    skills,
  ] = await Promise.all([
    prisma.course.findMany({
      select: {
        academyCourse: { select: { line: true } },
        description: true,
        id: true,
        title: true,
      },
      where: own,
    }),
    prisma.chapter.findMany({ select: { id: true, title: true }, where: own }),
    prisma.lesson.findMany({ select: { id: true, title: true }, where: own }),
    prisma.product.findMany({ select: { id: true, name: true }, where: own }),
    prisma.brandDocument.findMany({ select: { id: true, title: true }, where: own }),
    prisma.brandOpening.findMany({ select: { id: true, title: true }, where: own }),
    prisma.brandProblem.findMany({ select: { id: true, title: true }, where: own }),
    prisma.step.findMany({
      select: {
        answerExplanations: { select: { id: true }, where },
        content: true,
        id: true,
        mediaAssetId: true,
        position: true,
        sharedTutorAnswers: { select: { id: true }, where },
        tutorFigures: { select: { id: true }, where },
      },
      where: {
        OR: [
          where,
          { answerExplanations: { some: where } },
          { sharedTutorAnswers: { some: where } },
          { tutorFigures: { some: where } },
        ],
        lesson: { organizationId },
      },
    }),
    prisma.mediaAsset.findMany({ select: { alt: true, id: true, url: true }, where }),
    prisma.item.findMany({
      select: {
        answerExplanations: { select: { id: true }, where },
        content: true,
        id: true,
        skill: {
          select: {
            lessons: {
              orderBy: { lessonId: "asc" },
              select: { lesson: { select: { title: true } } },
              take: 1,
              where: ownLesson,
            },
          },
        },
      },
      where: { OR: [where, { answerExplanations: { some: where } }], organizationId },
    }),
    prisma.source.findMany({
      select: { id: true, title: true },
      where: { ...where, ownerId: null },
    }),
    prisma.lessonSkill.findMany({
      orderBy: { lessonId: "asc" },
      select: { lesson: { select: { title: true } }, skillId: true },
      where: { ...ownLesson, skillId: { in: ids } },
    }),
  ]);

  const stepPictures = steps.flatMap((step) => step.mediaAssetId ?? []);

  const shown =
    stepPictures.length > 0
      ? await prisma.mediaAsset.findMany({
          select: { alt: true, id: true, url: true },
          where: { id: { in: stepPictures } },
        })
      : [];

  const beside = steps.flatMap((step) => {
    const [opening] = readScreenTexts(step.content);
    const parts = [step.answerExplanations, step.sharedTutorAnswers, step.tutorFigures].flat();

    return opening ? [step, ...parts].map(({ id }): [string, string] => [id, opening]) : [];
  });

  const asked = items.flatMap(({ answerExplanations, content, id }) => {
    const question = readQuestionText(content);

    return question
      ? [{ id }, ...answerExplanations].map((row) => [row.id, question] as const)
      : [];
  });

  return {
    beside: new Map([...beside, ...asked]),
    lessons: new Map(
      items.flatMap(({ id, skill }) => skill.lessons.map(({ lesson }) => [id, lesson.title])),
    ),
    lines: new Map(
      courses.flatMap(({ academyCourse, description, id }) => {
        const line = academyCourse?.line ?? description;
        return line ? [[id, line]] : [];
      }),
    ),
    pictures: new Map([...pictures, ...shown].map(({ alt, id, url }) => [id, { alt, url }])),
    questions: new Map(items.map(({ content, id }) => [id, content])),
    screens: new Map(
      steps.map(({ id, mediaAssetId, position }) => [id, { mediaAssetId, position }]),
    ),
    titles: new Map([
      // What a lesson teaches is told under that lesson.
      ...skills.map((row): [string, string] => [row.skillId, row.lesson.title]),
      ...[
        ...courses,
        ...chapters,
        ...lessons,
        ...documents,
        ...openings,
        ...problems,
        ...sources,
      ].map((row): [string, string] => [row.id, row.title]),
      ...products.map((row): [string, string] => [row.id, row.name]),
    ]),
  };
}
