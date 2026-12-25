import "server-only";
import { eq, foundRow, tables, type TransactionClient } from "@zoonk/db";
import { getContentCountryScope } from "../../library/content-country";
import { type CompanyDb } from "../access/company-db";

export async function setCourseCountry(
  { db, tx }: { db: CompanyDb; tx: TransactionClient },
  { courseId, language }: { courseId: string; language: string },
): Promise<void> {
  const company = await db.query.teamsCompanies.findFirst();

  foundRow(
    await tx
      .update(tables.courses)
      .set({ country: getContentCountryScope({ country: company?.country, language }) })
      .where(eq(tables.courses.id, courseId))
      .returning({ id: tables.courses.id }),
  );
}
