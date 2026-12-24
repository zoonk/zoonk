"use client";

import { useChange } from "@/components/use-change";
import { bringBackAction } from "@/lib/actions/company-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted, useFormatter } from "next-intl";

type Lost = Extract<
  Awaited<ReturnType<typeof bringBackAction>>,
  { status: "ready" }
>["data"]["lost"];

/** What they did before and don't now, to end “no longer”: “leads Support or writes courses”. Null when nothing is missing. */
function useLostWords() {
  const t = useExtracted();
  const format = useFormatter();

  const roles = {
    owns: t({ description: "Ends “Ana is back, but no longer…”.", message: "owns the company" }),
    runs: t({ description: "Ends “Ana is back, but no longer…”.", message: "runs the training" }),
    writes: t({ description: "Ends “Ana is back, but no longer…”.", message: "writes courses" }),
  };

  return {
    toLost: ({ leads, role }: Lost): string | null => {
      const parts = [
        leads.length > 0
          ? t({
              description: "Ends “Ana is back, but no longer…”. {teams} is one team or several.",
              message: "leads {teams}",
              values: { teams: format.list(leads, { type: "disjunction" }) },
            })
          : null,
        role && roles[role],
      ].filter((part) => part !== null);

      return parts.length > 0 ? format.list(parts, { type: "disjunction" }) : null;
    },
  };
}

/** Puts somebody who was taken out back where they were, right after or days later. */
export function useBringBack(company: string) {
  const t = useExtracted();
  const router = useRouter();
  const { toLost } = useLostWords();
  const { change, pending } = useChange();

  const bringBack = ({ id, name }: { id: string; name: string }) =>
    change(() => bringBackAction(company, id), {
      onReady: ({ lost, waitsForPlan }) => {
        const what = toLost(lost);

        if (what) {
          showSuccessToast(
            t({
              description:
                "Somebody who left a company is there again, without what they did there before. {what} is such as “leads Support”.",
              message: "{name} is back, but no longer {what}",
              values: { name, what },
            }),
            {
              label: t("Who does what"),
              onClick: () => router.push(getCompanyPath(company, "/settings/roles")),
            },
          );

          return;
        }

        showSuccessToast(
          waitsForPlan
            ? t("They get in once your plan starts")
            : t({
                description: "Somebody who was taken out of a company is there again.",
                message: "{name} is back",
                values: { name },
              }),
        );
      },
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
