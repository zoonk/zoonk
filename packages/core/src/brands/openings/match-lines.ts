import "server-only";
import { matchOpeningSkills } from "@zoonk/ai/tasks/brands/match-opening-skills";
import { type Filter, asc, db, tables } from "@zoonk/db";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { holdBoundedCompanyWork } from "../billing/hold-company-work";
import { sitePageTags } from "../sites/get-site";
import { saveOnLines } from "./_utils/line-rows";
import { getOpeningChapterKey } from "./_utils/opening-chapter";
import {
  countPostingFailure,
  finishPostingWork,
  keepOwed,
  toRevision,
} from "./_utils/posting-work";

/** A long posting and ten lessons, read by the priciest model of the chain. */
const MATCH_MICROS = 5000;

export type OwedMatch = { language: string; openingId: string };

/**
 * What a model would read to tie a job's requirements to its lessons, in each language it has them
 * in. A line tied in that language already, by the company or an earlier run, isn't asked about.
 */
async function findMatches(where: Filter<"brandOpenings">) {
  const openings = await db.query.brandOpenings.findMany({
    where,
    with: {
      lines: {
        orderBy: (row) => [asc(row.section), asc(row.position)],
        where: { position: { isNotNull: true }, section: { in: ["asks", "plus"] } },
        with: { skills: { with: { skill: { columns: { language: true } } } }, words: true },
      },
    },
  });

  const chapters = await db.query.chapters.findMany({
    columns: { identityKey: true, language: true },
    where: {
      identityKey: { in: openings.map(({ id }) => getOpeningChapterKey(id)) },
      outlineStatus: "completed",
    },
    with: {
      lessons: {
        columns: {},
        orderBy: (row) => [asc(row.position), asc(row.lessonId)],
        with: {
          lesson: {
            columns: { title: true },
            with: {
              skills: { columns: {}, with: { skill: { columns: { id: true, name: true } } } },
            },
          },
        },
      },
    },
  });

  return openings.flatMap(({ id, language: writtenIn, lines, organizationId, title }) =>
    chapters
      .filter(({ identityKey }) => identityKey === getOpeningChapterKey(id))
      .map(({ language, lessons }) => {
        const skills = uniqueBy(
          lessons.flatMap(({ lesson }) =>
            lesson.skills.map(({ skill }) => ({ ...skill, lesson: lesson.title })),
          ),
          (skill) => skill.id,
        );

        const untied = lines.filter((line) =>
          line.skills.every(({ skill }) => skill.language !== language),
        );

        return {
          language,
          lines: untied.flatMap((line) => {
            const own = line.words.find((word) => word.language === writtenIn) ?? line.words[0];
            return own ? [{ id: line.id, text: own.text }] : [];
          }),
          openingId: id,
          skills,
          title,
          work: {
            id: `match:${id}:${language}`,
            organizationId,
            revision: toRevision([...lines, ...skills].map((one) => one.id)),
          },
        };
      })
      .filter((match) => match.lines.length > 0 && match.skills.length > 0),
  );
}

async function findMatch({ language, openingId }: OwedMatch) {
  const matches = await findMatches({ id: openingId });
  return matches.find((match) => match.language === language) ?? null;
}

/**
 * The jobs with a requirement no model compared yet with what their lessons teach now, in each
 * language on its own.
 */
export async function listOwedMatches(organizationId: string): Promise<OwedMatch[]> {
  const owed = await keepOwed(await findMatches({ organizationId, status: "open" }));
  return owed.map(({ language, openingId }) => ({ language, openingId }));
}

/**
 * Ties what a job asks for to the skills its lessons in this language teach, so a check beside a line
 * and its number of lessons are both true.
 */
export async function matchOpeningLines(owed: OwedMatch): Promise<void> {
  const match = await findMatch(owed);

  if (!match) {
    return;
  }

  const { lines, skills, title, work } = match;

  const { data } = await matchOpeningSkills({
    job: title,
    lines: lines.map((line) => line.text),
    skills,
  });

  const { organizationId } = work;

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

      await finishPostingWork(tx, work);
    },
  });

  revalidateCourseContent(sitePageTags(organizationId));
}

/** Counted once a run gave up on it, so one that can't work stops being tried. */
export async function countFailedMatch(owed: OwedMatch): Promise<void> {
  const match = await findMatch(owed);

  if (match) {
    await countPostingFailure(match.work);
  }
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
