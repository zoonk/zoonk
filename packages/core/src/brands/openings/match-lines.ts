import "server-only";
import { matchOpeningSkills } from "@zoonk/ai/tasks/brands/match-opening-skills";
import { type Filter, asc, db, eq, foundRow, sql, tables } from "@zoonk/db";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { holdBoundedCompanyWork } from "../billing/hold-company-work";
import { sitePageTags } from "../sites/get-site";
import { saveOnLines } from "./_utils/line-rows";
import { getOpeningChapterKey } from "./_utils/opening-chapter";

/** A long posting and ten lessons, read by the priciest model of the chain. */
const MATCH_MICROS = 5000;

/** What a lesson can give someone a check for. */
const REQUIREMENT = { section: { in: ["asks", "plus"] } } satisfies Filter<"openingLines">;

export type OwedMatch = { language: string; openingId: string };

/**
 * The jobs whose lessons, or one of their requirements, are newer than the last time a model worked on
 * the job: a posting read again, a line the company wrote, or a run that never finished.
 */
export async function listOwedMatches(organizationId: string): Promise<OwedMatch[]> {
  const openings = await db.query.brandOpenings.findMany({
    columns: { generatedAt: true, id: true },
    where: { lines: REQUIREMENT, organizationId, status: "open" },
    with: {
      lines: {
        columns: {},
        extras: { createdAt: (row) => sql<Date>`uuid_extract_timestamp(${row.id})` },
        where: REQUIREMENT,
      },
    },
  });

  if (openings.length === 0) {
    return [];
  }

  const chapters = await db.query.chapters.findMany({
    columns: { generatedAt: true, identityKey: true, language: true },
    where: {
      identityKey: { in: openings.map(({ id }) => getOpeningChapterKey(id)) },
      outlineStatus: "completed",
    },
  });

  return openings.flatMap(({ generatedAt, id, lines }) => {
    const isNewer = (time: Date) => !generatedAt || new Date(time) > generatedAt;
    const hasNewLine = lines.some(({ createdAt }) => isNewer(createdAt));

    return chapters
      .filter(
        (chapter) =>
          chapter.identityKey === getOpeningChapterKey(id) &&
          (hasNewLine || isNewer(chapter.generatedAt)),
      )
      .map(({ language }) => ({ language, openingId: id }));
  });
}

function findLessons({ language, openingId }: OwedMatch) {
  return db.query.chapterLessons.findMany({
    orderBy: (row) => [asc(row.position), asc(row.lessonId)],
    where: { chapter: { identityKey: getOpeningChapterKey(openingId), language } },
    with: { lesson: { columns: { title: true }, with: { skills: { with: { skill: true } } } } },
  });
}

/**
 * The requirements no lesson in this language is tied to, so what the company tied stays as it is. One
 * it took out is among them, so an undo brings it back with its lessons.
 */
function findUntied({ language, openingId }: OwedMatch) {
  return db.query.brandOpenings
    .findFirst({
      where: { id: openingId },
      with: {
        allLines: {
          orderBy: (row) => [asc(row.section), asc(row.position)],
          where: { ...REQUIREMENT, NOT: { skills: { skill: { language } } } },
          with: { words: true },
        },
      },
    })
    .then((row) => row ?? null);
}

/**
 * Ties what a job asks for to the skills its lessons in this language teach, so a check beside a line
 * and its number of lessons are both true.
 */
export async function matchOpeningLines(match: OwedMatch): Promise<void> {
  const [opening, lessons] = await Promise.all([findUntied(match), findLessons(match)]);

  const lines = (opening?.allLines ?? []).flatMap(({ id, words }) => {
    const own = words.find((word) => word.language === opening?.language) ?? words[0];
    return own ? [{ id, text: own.text }] : [];
  });

  const skills = uniqueBy(
    lessons.flatMap(({ lesson }) =>
      lesson.skills.map(({ skill }) => ({ id: skill.id, lesson: lesson.title, name: skill.name })),
    ),
    (skill) => skill.id,
  );

  if (!opening || lines.length === 0 || skills.length === 0) {
    return;
  }

  const { data, provenance } = await matchOpeningSkills({
    job: opening.title,
    lines: lines.map((line) => line.text),
    skills,
  });

  const { organizationId } = opening;

  await saveOnLines({
    lines: lines.map(({ id }, index) => ({
      id,
      made: (data.lines[index] ?? []).flatMap((skill) => skills[skill]?.id ?? []),
    })),
    organizationId,
    save: async (tx, values) => {
      if (values.length > 0) {
        await tx
          .insert(tables.openingLineSkills)
          .values(values.map(({ lineId, value }) => ({ lineId, skillId: value })))
          .onConflictDoNothing();
      }

      foundRow(
        await tx
          .update(tables.brandOpenings)
          .set(toProvenanceData(provenance))
          .where(eq(tables.brandOpenings.id, opening.id))
          .returning({ id: tables.brandOpenings.id }),
      );
    },
  });

  revalidateCourseContent(sitePageTags(organizationId));
}

/**
 * Once for lessons just written or a line just changed, so a company with no plan has it too. Null
 * when it's ours to pay.
 */
export async function holdOpeningMatch({
  language,
  openingId,
  runId,
}: OwedMatch & { runId: string }): Promise<string | null> {
  const opening = await db.query.brandOpenings.findFirst({
    columns: { organizationId: true },
    where: { id: openingId },
  });

  return opening
    ? holdBoundedCompanyWork({
        costMicros: MATCH_MICROS,
        id: `opening-skills:${runId}:${openingId}:${language}`,
        organizationId: opening.organizationId,
      })
    : null;
}
