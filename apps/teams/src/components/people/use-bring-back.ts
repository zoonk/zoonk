"use client";

import { useChange } from "@/components/use-change";
import { bringBackAction } from "@/lib/actions/company-actions";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";

/** Puts somebody who was taken out back where they were, right after or days later. */
export function useBringBack(company: string) {
  const t = useExtracted();
  const { change, pending } = useChange();

  const bringBack = ({ id, name }: { id: string; name: string }) =>
    change(() => bringBackAction(company, id), {
      onReady: ({ waitsForPlan }) =>
        showSuccessToast(
          waitsForPlan
            ? t("They get in once your plan starts")
            : t({
                description: "Somebody who was taken out of a company is there again.",
                message: "{name} is back",
                values: { name },
              }),
        ),
      refusals: {
        taken: t({
          description:
            "Somebody who left can't be brought back: a person who's there now has the same email or number.",
          message: "Somebody there now has their email or number.",
        }),
      },
    });

  return { bringBack, pending };
}
