import { type TeamsSituation, foundRow, tables } from "@zoonk/db";
import { type CompanyDb } from "../access/company-db";

/** Nobody gets it until it's opened. */
export async function addSituation(
  db: CompanyDb,
  {
    channels,
    language,
    page,
  }: Pick<TeamsSituation, "channels" | "language" | "page"> & { page: { title: string } },
) {
  const made = foundRow(
    await db
      .insert(tables.teamsSituations)
      .values({ channels, isOpen: false, language, page, title: page.title })
      .returning(),
  );

  return {
    aboutId: made.id,
    after: { title: page.title },
    before: null,
    output: { situationId: made.id },
  };
}
