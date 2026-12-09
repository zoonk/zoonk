import { getExtracted } from "next-intl/server";
import { PlanIncludes } from "./plan-includes";

const PLUS_BENEFITS = ["plan", "mocks", "buddy", "calls", "certificates"] as const;

export const PLUS_BENEFIT_COUNT = PLUS_BENEFITS.length;

/** Call minutes stay off it, with or without Plus: Plus has higher call limits, never a number. */
export async function PlusBenefits({ summaryAs }: { summaryAs?: "card" | "section" }) {
  const t = await getExtracted();

  const texts: Record<(typeof PLUS_BENEFITS)[number], string> = {
    buddy: t("An AI study buddy whenever you're stuck"),
    calls: t("More speaking practice calls"),
    certificates: t("A certificate for every level you finish"),
    mocks: t("Mock exams, timed like the real one"),
    plan: t("Your whole study plan, with no monthly limit on lessons"),
  };

  return (
    <PlanIncludes
      items={PLUS_BENEFITS.map((id) => ({ id, text: texts[id] }))}
      summary={t("Every goal · every lesson")}
      summaryAs={summaryAs}
    />
  );
}
