import { type TransactionClient } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { lockSourceBlueprint } from "../../../plans/_utils/plan-source-publication";
import { lockPlanInputWrite } from "../../_utils/plan-input-write";

export function inLanguage(language: string) {
  return [
    { language: { equals: escapeLike(language), mode: "insensitive" as const } },
    { language: { mode: "insensitive" as const, startsWith: escapeLike(`${language}-`) } },
    { language: { mode: "insensitive" as const, startsWith: escapeLike(`${language}_`) } },
  ];
}

export function lockExamLanguagePlans(
  tx: TransactionClient,
  examBlueprintId: string,
  language: string | (() => Promise<readonly string[]>),
  planId?: string,
) {
  return lockPlanInputWrite({
    loadPlanIds: async () => {
      const languages = typeof language === "string" ? [language] : await language();

      const plans = await tx.plan.findMany({
        select: { id: true },
        where: {
          goal: { OR: languages.flatMap((locale) => inLanguage(locale)), examBlueprintId },
          id: planId,
        },
      });

      return plans.map((plan) => plan.id);
    },
    lockSources: () => lockSourceBlueprint(tx, examBlueprintId),
    tx,
  });
}
