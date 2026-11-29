import "server-only";
import { prisma } from "@zoonk/db";
import { refreshMistakes } from "../../mistakes/refresh-mistakes";
import { findFixedQuestions } from "./_utils/fixed-questions";
import { contentFixChangesSchema } from "./contract";

/** Internal workflow bridge for the work an applied fix owes the open mistakes that replay what it corrected. */
export async function refreshFixedMistakes(fixId: string): Promise<void> {
  const fix = await prisma.contentFix.findUnique({
    select: { changes: true, status: true },
    where: { id: fixId },
  });

  if (fix?.status !== "applied") {
    return;
  }

  const { itemIds, screens, variantIds } = findFixedQuestions(
    contentFixChangesSchema.parse(fix.changes),
  );

  const variants =
    variantIds.length > 0
      ? await prisma.stepVariant.findMany({
          select: { stepId: true },
          where: { id: { in: variantIds } },
        })
      : [];

  const variantScreens = variants.map(({ stepId }): [string, string] => [stepId, stepId]);
  await refreshMistakes({ itemIds, screens: new Map([...variantScreens, ...screens]) });
}
