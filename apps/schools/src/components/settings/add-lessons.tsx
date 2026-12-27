"use client";

import { Surface } from "@zoonk/learn/_components/surface";
import { useExtracted } from "next-intl";
import { PlanChangeButton } from "./plan-change-button";

/** From School to School and lessons, with what's charged now said before it is. */
export function AddLessons({
  dueNow,
  has,
  monthly,
  name,
  schoolId,
}: {
  /** Null when nothing is, such as during a trial. */
  dueNow: string | null;
  /** What the other plan adds. */
  has: string;
  monthly: string;
  /** The other plan's. */
  name: string;
  schoolId: string;
}) {
  const t = useExtracted();

  return (
    <Surface className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-medium">{name}</h2>
        <p className="text-muted-foreground text-sm">{has}</p>
        <p className="text-muted-foreground text-sm">
          {t({
            description: "What a school would pay a month if it added lessons to its plan.",
            message: "{price} a month for everything",
            values: { price: monthly },
          })}
        </p>
      </div>
      <PlanChangeButton
        change={{ schoolId, what: "addLessons" }}
        description={
          dueNow
            ? t(
                "It’s the difference for the rest of this month. From the next one, everything is {price} a month.",
                { price: monthly },
              )
            : t("Nothing to pay now. From the next payment, everything is {price} a month.", {
                price: monthly,
              })
        }
        title={
          dueNow ? t("Pay {price} now?", { price: dueNow }) : t("Add lessons to what you pay?")
        }
      >
        {t({ description: "Adds the lessons to a school's plan.", message: "Add lessons" })}
      </PlanChangeButton>
    </Surface>
  );
}
