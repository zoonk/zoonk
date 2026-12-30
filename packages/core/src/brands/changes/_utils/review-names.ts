import "server-only";
import { type ContentFixUnit, type Filter, db } from "@zoonk/db";
import { collectJsonStrings, isJsonObject } from "@zoonk/utils/json";
import { OWN_FILES_WEB_PATH, toOwnFileUrl } from "@zoonk/utils/user-blobs";
import { isUuid } from "@zoonk/utils/uuid";
import { type StoredChange } from "../../../content-fixes/contract";
import { type BrandActor, DASHBOARD_CLIENT } from "../../_utils/brand-actor";
import { contentSeenBy } from "../../_utils/team-only";
import { readScreenTexts } from "./screen-lines";

/** Read by the team, so its files are at an address only they can open. */
export type ReviewPicture = {
  alt: string | null;
  /** The same picture moving. */
  clipUrl: string | null;
  height: number | null;
  url: string;
  width: number | null;
};

export type ReviewNames = {
  /** What the screen or the question says that an answer, an explanation or a drawing sits beside, by either's id. */
  beside: ReadonlyMap<string, string>;
  /** The pictures drawn for this change, by the key its screens ask for them with. */
  drawn?: ReadonlyMap<string, ReviewPicture>;
  /** What a course says under its title on the company's page. */
  lines: ReadonlyMap<string, string>;
  /** The lesson a practice question is about, by the question's id. */
  lessons: ReadonlyMap<string, string>;
  /** The chapters, lessons and screens on the company's page, which are shown as its visitors see them. */
  onPage: ReadonlySet<string>;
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

/** The topics of the company's page, each by a name it has. */
async function loadTopicNames({
  ids,
  organizationId,
}: {
  ids: readonly string[];
  organizationId: string;
}): Promise<[string, string][]> {
  const topics = await db.query.brandTopics.findMany({
    columns: { id: true },
    where: { id: { in: [...ids] }, organizationId },
    with: { words: { columns: { name: true }, limit: 1, orderBy: { language: "asc" } } },
  });

  return topics.flatMap(({ id, words }) => words.map(({ name }): [string, string] => [id, name]));
}

function toUrl(url: string): string {
  return toOwnFileUrl({ baseUrl: OWN_FILES_WEB_PATH, url });
}

function toTeamPicture(picture: ReviewPicture): ReviewPicture {
  return {
    ...picture,
    clipUrl: picture.clipUrl && toUrl(picture.clipUrl),
    url: toUrl(picture.url),
  };
}

/** Pictures by id: the ones lessons show, and the company's own that no lesson shows yet. */
async function loadPictures({
  ids,
  organizationId,
}: {
  ids: readonly string[];
  organizationId: string;
}): Promise<Map<string, ReviewPicture>> {
  if (ids.length === 0) {
    return new Map();
  }

  const id = { in: [...ids] };

  const [sent, live] = await Promise.all([
    db.query.brandAttachments.findMany({ where: { id, organizationId } }),
    db.query.mediaAssets.findMany({
      columns: { alt: true, clipUrl: true, height: true, id: true, url: true, width: true },
      where: { id },
    }),
  ]);

  return new Map([
    ...sent.map(
      ({ clipUrl, height, id: pictureId, url, width }) =>
        [pictureId, toTeamPicture({ alt: null, clipUrl, height, url, width })] as const,
    ),
    ...live.map(({ id: pictureId, ...picture }) => [pictureId, toTeamPicture(picture)] as const),
  ]);
}

/** The changed chapters, lessons and screens that are on the company's page, by id. */
async function findOnPage({
  ids,
  organizationId,
}: {
  ids: string[];
  organizationId: string;
}): Promise<Set<string>> {
  const changedId = { in: ids };
  const lessonsChanged = [{ lessonId: changedId }, { lesson: { steps: { id: changedId } } }];

  const changed = {
    chapter: { OR: [{ id: changedId }, { lessons: { OR: lessonsChanged } }] },
  } satisfies Filter<"courseChapters">;

  const places = await db.query.courseChapters.findMany({
    columns: { chapterId: true },
    where: { ...changed, course: { academyCourse: true, organizationId } },
    with: {
      chapter: {
        columns: {},
        with: {
          lessons: {
            columns: { lessonId: true },
            where: { OR: lessonsChanged },
            with: {
              lesson: {
                columns: {},
                with: { steps: { columns: { id: true }, where: { id: changedId } } },
              },
            },
          },
        },
      },
    },
  });

  return new Set(
    places.flatMap(({ chapter, chapterId }) => [
      chapterId,
      ...chapter.lessons.flatMap(({ lesson, lessonId }) => [
        lessonId,
        ...lesson.steps.map(({ id }) => id),
      ]),
    ]),
  );
}

/** An AI is never told a visitor's words as if they were the company's. */
function findProblemNames({
  own,
  viewer: { clientId },
}: {
  own: Filter<"brandProblems">;
  viewer: Pick<BrandActor, "clientId">;
}) {
  return db.query.brandProblems.findMany({
    columns: { id: true, title: true },
    where: { ...own, ...(clientId !== DASHBOARD_CLIENT && { fromVisitor: false }) },
  });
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
  viewer: Pick<BrandActor, "clientId" | "seesTeam">;
}): Promise<ReviewNames> {
  const ids = [
    ...new Set([
      ...units.map(({ unitId }) => unitId),
      ...collectJsonStrings(changes).filter((text) => isUuid(text)),
    ]),
  ];

  const where = { id: { in: [...ids] } } satisfies Filter<"answerExplanations">;
  const own = { ...where, organizationId } satisfies Filter<"courses">;

  const ownLesson = {
    lesson: { organizationId, ownerId: { isNull: true }, ...contentSeenBy(viewer) },
  } satisfies Filter<"lessonSkills">;

  const [
    courses,
    chapters,
    lessons,
    products,
    documents,
    openings,
    problems,
    steps,
    items,
    sources,
    skills,
    topicNames,
    onPage,
  ] = await Promise.all([
    db.query.courses.findMany({
      columns: { description: true, id: true, title: true },
      where: own,
    }),
    db.query.chapters.findMany({ columns: { id: true, title: true }, where: own }),
    db.query.lessons.findMany({ columns: { id: true, title: true }, where: own }),
    db.query.products.findMany({ columns: { id: true, name: true }, where: own }),
    db.query.brandDocuments.findMany({ columns: { id: true, title: true }, where: own }),
    db.query.brandOpenings.findMany({ columns: { id: true, title: true }, where: own }),
    findProblemNames({ own, viewer }),
    db.query.steps.findMany({
      columns: { content: true, id: true, mediaAssetId: true, position: true },
      where: {
        OR: [
          where,
          { answerExplanations: where },
          { sharedTutorAnswers: where },
          { tutorFigures: where },
        ],
        lesson: { organizationId },
      },
      with: {
        answerExplanations: { columns: { id: true }, where },
        sharedTutorAnswers: { columns: { id: true }, where },
        tutorFigures: { columns: { id: true }, where },
      },
    }),
    db.query.items.findMany({
      columns: { content: true, id: true },
      where: { OR: [where, { answerExplanations: where }], organizationId },
      with: {
        answerExplanations: { columns: { id: true }, where },
        skill: {
          columns: {},
          with: {
            lessons: {
              columns: {},
              limit: 1,
              orderBy: { lessonId: "asc" },
              where: ownLesson,
              with: { lesson: { columns: { title: true } } },
            },
          },
        },
      },
    }),
    db.query.sources.findMany({
      columns: { id: true, title: true },
      where: { ...where, ownerId: { isNull: true } },
    }),
    db.query.lessonSkills.findMany({
      columns: { skillId: true },
      orderBy: { lessonId: "asc" },
      where: { ...ownLesson, skillId: { in: [...ids] } },
      with: { lesson: { columns: { title: true } } },
    }),
    loadTopicNames({ ids, organizationId }),
    findOnPage({ ids, organizationId }),
  ]);

  const pictures = await loadPictures({
    ids: [...ids, ...steps.flatMap((step) => step.mediaAssetId ?? [])],
    organizationId,
  });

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
      courses.flatMap(({ description, id }) => (description ? [[id, description]] : [])),
    ),
    onPage,
    pictures,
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
      ...topicNames,
    ]),
  };
}
