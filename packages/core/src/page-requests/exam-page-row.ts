import "server-only";
import { type TransactionClient, db, foundRow, tables } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { normalizeString } from "@zoonk/utils/string";
import { getAvailableCourseSlug } from "../library/_utils/available-course-slug";
import { getContentCountryScope } from "../library/content-country";
import { listExamReadings } from "../library/exams/find-exam-job";
import { toLearnerBlueprint } from "../library/exams/words/learner-exam";
import { type ExamInLanguage } from "./exams-without-page";

/** One exam's pages in every language. */
async function findFamilyId(tx: TransactionClient, examId: string): Promise<string> {
  const sibling = await tx.query.courses.findFirst({
    columns: { familyId: true },
    where: { examId, familyId: { isNotNull: true } },
  });

  return (
    sibling?.familyId ??
    foundRow(
      await tx.insert(tables.courseFamilies).values({}).returning({ id: tables.courseFamilies.id }),
    ).id
  );
}

/** Internal workflow bridge. The exam's one page in a language, hidden until its copy is written. */
export async function findOrCreateExamPage({ examId, language }: ExamInLanguage): Promise<string> {
  const [[first], organization] = await Promise.all([
    listExamReadings({ examId, languages: [language] }),
    db.query.organizations.findFirst({ where: { slug: AI_ORG_SLUG } }).then(foundRow),
  ]);

  if (!first || first.visibility !== "public") {
    throw new Error(`Exam ${examId} can't have a public page`);
  }

  const { country, name: title } = await toLearnerBlueprint({
    blueprint: first,
    language,
    wording: "store",
  });

  return db.transaction(async (tx) => {
    await lockCourseHome({ homeId: organization.id, transaction: tx });

    const existing = await tx.query.courses.findFirst({
      columns: { id: true },
      where: { examId, language },
    });

    if (existing) {
      return existing.id;
    }

    const page = foundRow(
      await tx
        .insert(tables.courses)
        .values({
          country: getContentCountryScope({ country, language }),
          examId,
          familyId: await findFamilyId(tx, examId),
          format: "exam",
          isPublished: false,
          language,
          normalizedTitle: normalizeString(title),
          organizationId: organization.id,
          outlineStatus: "completed",
          slug: await getAvailableCourseSlug(tx, {
            home: { organizationId: organization.id },
            language,
            title,
          }),
          title,
          visibility: "public",
        })
        .returning({ id: tables.courses.id }),
    );

    return page.id;
  });
}
