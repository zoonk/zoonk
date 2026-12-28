import { type SkillTest, type TransactionClient, tables } from "@zoonk/db";
import { createRandomCode } from "../_utils/random-code";
import {
  CERTIFICATE_CODE_LENGTH,
  type CourseCertificateDetails,
  type LanguageLevelCertificateDetails,
} from "../certificates/certificate-contract";

const NO_LESSONS: LanguageLevelCertificateDetails = { canDo: [], lessonsStudied: 0, minutes: null };

/** What the level covers, in the course's own words, until finishing its lessons says it in full. */
async function readCourse(
  tx: TransactionClient,
  { courseId, courseLevel }: Pick<SkillTest, "courseId" | "courseLevel">,
) {
  const course =
    courseId && courseLevel
      ? await tx.query.courses.findFirst({
          columns: { title: true },
          where: { id: courseId },
          with: {
            courseChapters: {
              columns: {},
              orderBy: { position: "asc" },
              where: { level: courseLevel },
              with: { chapter: { columns: { title: true } } },
            },
          },
        })
      : null;

  const details: CourseCertificateDetails | null = course
    ? {
        audience: null,
        category: null,
        lessonsStudied: 0,
        lessonsTestedOut: 0,
        minutes: null,
        topics: course.courseChapters.map(({ chapter }) => chapter.title),
      }
    : null;

  return { details, title: course?.title ?? null };
}

export async function recordPass(tx: TransactionClient, sitting: SkillTest, testedAt: Date) {
  const { userId, key, kind, courseId, courseLevel, language, level, targetLanguage } = sitting;
  const table = tables.certificates;
  const { details, title } = await readCourse(tx, sitting);

  await tx
    .insert(table)
    .values({
      code: createRandomCode(CERTIFICATE_CODE_LENGTH),
      courseId,
      courseLevel,
      details: details ?? NO_LESSONS,
      key,
      kind,
      language,
      level,
      targetLanguage,
      testedAt,
      title,
      userId,
    })
    .onConflictDoUpdate({ set: { testedAt }, target: [table.userId, table.kind, table.key] });
}
