"use client";

import { usePlanSheet } from "@/components/billing/plan-sheet-context";
import { useChange } from "@/components/use-change";
import { approvePeopleAction, declinePeopleAction } from "@/lib/actions/company-actions";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";

type Joining = { id: string; name: string };

export type LetIn = {
  count: number;
  /** Whether the plan's sheet opened, for whoever gets in only once the company has one. Null with a plan. */
  plan: Promise<boolean> | null;
  /** What to say of it. */
  words: string;
};

/** Says yes to whoever asked to join, from any page that shows them. */
export function useLetIn(company: string) {
  const t = useExtracted();
  const openPlan = usePlanSheet();
  const { change, pending } = useChange();

  const letIn = (people: readonly Joining[], onIn?: (answer: LetIn) => void) =>
    change(
      () =>
        approvePeopleAction(
          company,
          people.map(({ id }) => id),
        ),
      {
        onReady: ({ in: count, needsPlan }) =>
          onIn?.({
            count,
            plan: needsPlan > 0 ? openPlan() : null,
            words:
              needsPlan > 0
                ? t("They get in once your plan starts")
                : t("{count, plural, one {# person is in} other {# people are in}}", { count }),
          }),
        refusals: { answered: t("Somebody else already answered.") },
      },
    );

  return { letIn, pending };
}

export function useDecline(company: string) {
  const t = useExtracted();
  const { change, pending } = useChange();

  const decline = ({ id }: Joining, onDeclined?: () => void) =>
    change(() => declinePeopleAction(company, [id]), {
      onReady: onDeclined,
      refusals: { answered: t("Somebody else already answered.") },
    });

  return { decline, pending };
}

export function DeclineButton({
  person: { name },
  ...button
}: Omit<React.ComponentProps<typeof Button>, "aria-label" | "children" | "variant"> & {
  person: Joining;
}) {
  const t = useExtracted();

  return (
    <Button
      aria-label={t({
        description:
          "Names the button “Not ours”, which turns down somebody who asked to join. {name} is that person.",
        message: "Not ours: {name}",
        values: { name },
      })}
      variant="outline"
      {...button}
    >
      {t({ description: "Turns down somebody who asked to join.", message: "Not ours" })}
    </Button>
  );
}
