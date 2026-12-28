import "server-only";
import { translateJobPosting } from "@zoonk/ai/tasks/brands/translate-job-posting";
import { type Filter, asc, db, foundRow, tables } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { sitePageTags } from "../sites/get-site";
import { saveOnLines } from "./_utils/line-rows";
import { countPostingFailure, keepOwed, toRevision } from "./_utils/posting-work";

export type OwedTranslation = { language: string; openingId: string };

/** What each job lacks in each other language its company's page is in. */
async function findTranslations(where: Filter<"brandOpenings">) {
  const openings = await db.query.brandOpenings.findMany({
    where: {
      ...where,
      organization: { brandSite: { claimedAt: { isNotNull: true }, removedAt: { isNull: true } } },
    },
    with: {
      lines: {
        orderBy: (row) => [asc(row.section), asc(row.position)],
        where: { position: { isNotNull: true } },
        with: { words: true },
      },
      organization: {
        columns: { name: true },
        with: { brandSite: { columns: { languages: true } } },
      },
    },
  });

  return openings.flatMap(
    ({ id, language: writtenIn, lines, organization, organizationId, title }) =>
      (organization.brandSite?.languages ?? [])
        .map((language) => {
          const missing = lines.flatMap(({ id: lineId, section, words }) => {
            const own = words.find((word) => word.language === writtenIn) ?? words[0];

            return own && !words.some((word) => word.language === language)
              ? [{ id: lineId, section, text: own.text }]
              : [];
          });

          return {
            company: organization.name,
            language,
            missing,
            openingId: id,
            title,
            work: {
              id: `translate:${id}:${language}`,
              organizationId,
              revision: toRevision(missing.map((line) => line.id)),
            },
          };
        })
        .filter(({ missing }) => missing.length > 0),
  );
}

async function findTranslation({ language, openingId }: OwedTranslation) {
  const translations = await findTranslations({ id: openingId });
  return translations.find((translation) => translation.language === language) ?? null;
}

/** The jobs with a line nobody wrote yet in a language the company's page is in. */
export async function listOwedTranslations(organizationId: string): Promise<OwedTranslation[]> {
  const owed = await keepOwed(await findTranslations({ organizationId, status: "open" }));
  return owed.map(({ language, openingId }) => ({ language, openingId }));
}

/** Counted once a run gave up on it, so one that can't work stops being tried. */
export async function countFailedTranslation(owed: OwedTranslation): Promise<void> {
  const translation = await findTranslation(owed);

  if (translation) {
    await countPostingFailure(translation.work);
  }
}

/** Only the lines that lack this language, so a company's own edit costs its own words alone. */
export async function translateOwedPosting(owed: OwedTranslation): Promise<void> {
  const translation = await findTranslation(owed);

  if (!translation) {
    return;
  }

  const { company, language, missing, title, work } = translation;

  const { data } = await translateJobPosting({ company, job: title, language, lines: missing });

  const { organizationId } = work;

  await saveOnLines({
    lines: missing.map(({ id }, index) => ({ id, made: [foundRow(data.lines[index])] })),
    organizationId,
    save: async (tx, values) => {
      if (values.length > 0) {
        await tx
          .insert(tables.openingLineWords)
          .values(values.map(({ lineId, value }) => ({ language, lineId, text: value })))
          .onConflictDoNothing();
      }
    },
  });

  revalidateCourseContent(sitePageTags(organizationId));
}
