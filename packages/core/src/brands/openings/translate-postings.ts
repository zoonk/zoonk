import "server-only";
import { translateJobPosting } from "@zoonk/ai/tasks/brands/translate-job-posting";
import { asc, db, foundRow, tables } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { sitePageTags } from "../sites/get-site";
import { saveOnLines } from "./_utils/line-rows";

export type OwedTranslation = { language: string; openingId: string };

/** The jobs with a line nobody wrote yet in a language the company's page is in. */
export async function listOwedTranslations(organizationId: string): Promise<OwedTranslation[]> {
  const site = await db.query.brandSites.findFirst({
    columns: { languages: true },
    where: { claimedAt: { isNotNull: true }, organizationId, removedAt: { isNull: true } },
  });

  const openings = await db.query.brandOpenings.findMany({
    columns: { id: true },
    where: { lines: true, organizationId, status: "open" },
    with: { lines: { with: { words: { columns: { language: true } } } } },
  });

  return openings.flatMap(({ id, lines }) =>
    (site?.languages ?? [])
      .filter((language) =>
        lines.some(({ words }) => !words.some((word) => word.language === language)),
      )
      .map((language) => ({ language, openingId: id })),
  );
}

/** Only the lines that lack this language, so a company's own edit costs its own words alone. */
export async function translateOwedPosting({
  language,
  openingId,
}: OwedTranslation): Promise<void> {
  const opening = await db.query.brandOpenings.findFirst({
    where: { id: openingId },
    with: {
      lines: { orderBy: (row) => [asc(row.section), asc(row.position)], with: { words: true } },
      organization: { columns: { name: true } },
    },
  });

  const missing = (opening?.lines ?? []).flatMap(({ id, section, words }) => {
    const own = words.find((word) => word.language === opening?.language) ?? words[0];

    return own && !words.some((word) => word.language === language)
      ? [{ id, section, text: own.text }]
      : [];
  });

  if (!opening || missing.length === 0) {
    return;
  }

  const { data } = await translateJobPosting({
    company: opening.organization.name,
    job: opening.title,
    language,
    lines: missing,
  });

  const { organizationId } = opening;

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
