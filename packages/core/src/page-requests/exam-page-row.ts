import "server-only";
import { type ExamBlueprint, type TransactionClient, db, foundRow, tables } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { normalizeString } from "@zoonk/utils/string";
import { formatExamName } from "../exams/exam-name";
import { getAvailableCourseSlug } from "../library/_utils/available-course-slug";
import { getContentCountryScope } from "../library/content-country";
import { loadLearnerBlueprint } from "../library/exams/words/learner-exam";

/** One exam's pages in every language, whether one notice was worded in them or each had its own. */
async function findFamilyId(
  tx: TransactionClient,
  blueprint: Pick<ExamBlueprint, "identityKey">,
): Promise<string> {
  const sibling = await tx.query.courses.findFirst({
    columns: { familyId: true },
    where: {
      examBlueprint: { identityKey: blueprint.identityKey, ownerId: { isNull: true } },
      familyId: { isNotNull: true },
      format: "exam",
    },
  });

  return (
    sibling?.familyId ??
    foundRow(
      await tx.insert(tables.courseFamilies).values({}).returning({ id: tables.courseFamilies.id }),
    ).id
  );
}

/** Internal workflow bridge. The exam's page in a language, hidden until its copy is written. */
export async function findOrCreateExamPage({
  examBlueprintId,
  language,
}: {
  examBlueprintId: string;
  language: string;
}): Promise<string> {
  const [exam, organization] = await Promise.all([
    loadLearnerBlueprint({ examBlueprintId, language, wording: "store" }),
    db.query.organizations.findFirst({ where: { slug: AI_ORG_SLUG } }).then(foundRow),
  ]);

  if (!exam || exam.ownerId || exam.visibility !== "public") {
    throw new Error(`Exam ${examBlueprintId} can't have a public page`);
  }

  const title = formatExamName(exam);

  return db.transaction(async (tx) => {
    await lockCourseHome({ homeId: organization.id, transaction: tx });

    const existing = await tx.query.courses.findFirst({
      columns: { id: true },
      where: { examBlueprintId, language },
    });

    if (existing) {
      return existing.id;
    }

    const page = foundRow(
      await tx
        .insert(tables.courses)
        .values({
          country: getContentCountryScope({ country: exam.country, language }),
          examBlueprintId,
          familyId: await findFamilyId(tx, exam),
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
