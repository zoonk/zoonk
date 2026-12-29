import { getFeatureNames } from "@/components/marketing/marketing-names";
import { getExtracted } from "next-intl/server";
import { PlanIncludes } from "./plan-includes";
import { getPlanSummaries } from "./pricing-words";

const PLUS_BENEFITS = ["plan", "mocks", "buddy", "calls", "certificates", "tests", "page"] as const;

export const PLUS_BENEFIT_COUNT = PLUS_BENEFITS.length;

/** Call minutes stay off it, with or without Plus: Plus has higher call limits, never a number. */
export async function getPlusBenefits() {
  const [t, summaries, features] = await Promise.all([
    getExtracted(),
    getPlanSummaries(),
    getFeatureNames(),
  ]);

  const texts: Record<(typeof PLUS_BENEFITS)[number], string> = {
    buddy: t({
      description:
        "A benefit of Plus. {feature} is the name of the AI tutor feature, such as “Personal tutor”.",
      message: "{feature} whenever you’re stuck",
      values: { feature: features["personal-tutor"].name },
    }),
    calls: t({
      description:
        "A benefit of Plus. {feature} is the name of the speaking practice feature, such as “Conversation practice”.",
      message: "{feature}, with more calls",
      values: { feature: features["conversation-practice"].name },
    }),
    certificates: t("A certificate for every course and level you finish"),
    mocks: t({
      description: "[benefit] A benefit of Plus.",
      message: "Mock exams, timed like the real one",
    }),
    page: t({
      description:
        "A benefit of Plus: a page about them at an address of their own. “name” stands for the person’s name in the address; “.zoonk.me” never changes.",
      message: "Your own page at name.zoonk.me",
    }),
    plan: t("Your whole study plan, with no monthly limit on lessons"),
    tests: t({
      description:
        "A benefit of Plus: tests of what somebody knows. Passing one puts a check mark beside that skill on their page.",
      message: "Skill tests, with a check on your page when you pass",
    }),
  };

  return {
    items: PLUS_BENEFITS.map((id) => ({ id, text: texts[id] })),
    summary: summaries.plus.summary,
  };
}

export async function PlusBenefits({ summaryAs }: { summaryAs?: "card" | "section" }) {
  const { items, summary } = await getPlusBenefits();
  return <PlanIncludes items={items} summary={summary} summaryAs={summaryAs} />;
}
