import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { getContentCountryScope } from "../../library/content-country";
import { type CompanyDb } from "../access/company-db";

/** A company's course is set where it works, so its examples, money and laws are that country's. */
export async function setCourseCountry(
  { db, tx }: { db: CompanyDb; tx: TransactionClient },
  { courseId, language }: { courseId: string; language: string },
): Promise<void> {
  const company = await db.teamsCompany.findFirst();

  await tx.course.update({
    data: { country: getContentCountryScope({ country: company?.country, language }) },
    where: { id: courseId },
  });
}
