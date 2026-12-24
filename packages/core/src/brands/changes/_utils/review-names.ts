import "server-only";
import { type ContentFixUnit, type Filter, and, or, prisma, related } from "@zoonk/db";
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
  /** The lesson a practice question is about, by the question's id. */
  lessons: ReadonlyMap<string, string>;
  /** What a practice question asks, for a change that only names it. */
  questions: ReadonlyMap<string, unknown>;
  pictures: ReadonlyMap<string, ReviewPicture>;
  screens: ReadonlyMap<string, { mediaAssetId: string | null; position: number }>;
  /** What a problem says beside its title, which goes public with it. */
  summaries: ReadonlyMap<string, string>;
  titles: ReadonlyMap<string, string>;
};

function readQuestionText(content: unknown): string | null {
  const { question, statement } = isJsonObject(content) ? content : {};
  const asked = question ?? statement;
  return typeof asked === "string" ? asked : (readScreenTexts(content)[0] ?? null);
}

type NamedId = Parameters<Filter<"Course">>[0]["id"];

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

  const isNamed = (row: { id: NamedId }) => row.id.in(ids);
  const own = { organizationId };

  const ownLesson: Filter<"LessonSkill"> = (taught) =>
    taught.lesson.some({ organizationId, ownerId: null, ...contentSeenBy(viewer) });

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
    prisma.orm.public.Course.where(own).where(isNamed).select("id", "title").all(),
    prisma.orm.public.Chapter.where(own).where(isNamed).select("id", "title").all(),
    prisma.orm.public.Lesson.where(own).where(isNamed).select("id", "title").all(),
    prisma.orm.public.Product.where(own).where(isNamed).select("id", "name").all(),
    prisma.orm.public.BrandDocument.where(own).where(isNamed).select("id", "title").all(),
    prisma.orm.public.BrandOpening.where(own).where(isNamed).select("id", "title").all(),
    prisma.orm.public.BrandProblem.where(own).where(isNamed).select("id", "summary", "title").all(),
    prisma.orm.public.Step.where((row) =>
      and(
        or(
          isNamed(row),
          row.answerExplanations.some(isNamed),
          row.sharedTutorAnswers.some(isNamed),
          row.tutorFigures.some(isNamed),
        ),
        row.lesson.some((lesson) => lesson.organizationId.eq(organizationId)),
      ),
    )
      .select("content", "id", "mediaAssetId", "position")
      .include("answerExplanations", (answerExplanations) =>
        answerExplanations.where(isNamed).select("id"),
      )
      .include("sharedTutorAnswers", (sharedTutorAnswers) =>
        sharedTutorAnswers.where(isNamed).select("id"),
      )
      .include("tutorFigures", (tutorFigures) => tutorFigures.where(isNamed).select("id"))
      .all(),
    prisma.orm.public.MediaAsset.where(isNamed).select("alt", "id", "url").all(),
    prisma.orm.public.Item.where(own)
      .where((item) => or(isNamed(item), item.answerExplanations.some(isNamed)))
      .select("content", "id")
      .include("answerExplanations", (rows) => rows.where(isNamed).select("id"))
      .include("skill", (skill) =>
        skill.select("id").include("lessons", (teaching) =>
          teaching
            .where(ownLesson)
            .orderBy((taught) => taught.lessonId.asc())
            .limit(1)
            .select("lessonId")
            .include("lesson", (lesson) => lesson.select("title")),
        ),
      )
      .all(),
    prisma.orm.public.Source.where(isNamed).where({ ownerId: null }).select("id", "title").all(),
    prisma.orm.public.LessonSkill.where((lessonSkill, tools) =>
      and(ownLesson(lessonSkill, tools), lessonSkill.skillId.in(ids)),
    )
      .orderBy((lessonSkill) => lessonSkill.lessonId.asc())
      .select("skillId")
      .include("lesson", (lesson) => lesson.select("title"))
      .all(),
  ]);

  const stepPictures = steps.flatMap((step) => step.mediaAssetId ?? []);

  const shown =
    stepPictures.length > 0
      ? await prisma.orm.public.MediaAsset.where((mediaAsset) => mediaAsset.id.in(stepPictures))
          .select("alt", "id", "url")
          .all()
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
      items.flatMap(({ id, skill }) =>
        related(skill).lessons.map(({ lesson }) => [id, related(lesson).title] as const),
      ),
    ),
    pictures: new Map([...pictures, ...shown].map(({ alt, id, url }) => [id, { alt, url }])),
    questions: new Map(items.map(({ content, id }) => [id, content])),
    screens: new Map(
      steps.map(({ id, mediaAssetId, position }) => [id, { mediaAssetId, position }]),
    ),
    summaries: new Map(
      problems.flatMap(({ id, summary, title }) => (summary === title ? [] : [[id, summary]])),
    ),
    titles: new Map([
      // What a lesson teaches is told under that lesson.
      ...skills.map((row): [string, string] => [row.skillId, related(row.lesson).title]),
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
