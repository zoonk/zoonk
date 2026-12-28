import { type SkillTest, type TransactionClient, tables } from "@zoonk/db";
import { createRandomCode } from "../_utils/random-code";
import { CERTIFICATE_CODE_LENGTH } from "../certificates/certificate-contract";

export async function recordPass(tx: TransactionClient, sitting: SkillTest, testedAt: Date) {
  const { userId, key, kind, courseId, courseLevel, language, level, targetLanguage } = sitting;
  const table = tables.certificates;

  await tx
    .insert(table)
    .values({
      code: createRandomCode(CERTIFICATE_CODE_LENGTH),
      courseId,
      courseLevel,
      key,
      kind,
      language,
      level,
      targetLanguage,
      testedAt,
      userId,
    })
    .onConflictDoUpdate({ set: { testedAt }, target: [table.userId, table.kind, table.key] });
}
