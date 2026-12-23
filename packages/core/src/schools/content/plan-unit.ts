import "server-only";
import { planSchoolUnit } from "@zoonk/ai/tasks/schools/plan-school-unit";
import { isRefusedPublisher } from "../../library/sources/reuse-policy";
import { type PlannedUnit, type SchoolUnitInput } from "./school-unit-contract";

/** Internal workflow bridge: one model call, and a second when code finds something left out. */
export async function planUnit(input: SchoolUnitInput): Promise<PlannedUnit> {
  const { analytics, grade, items, language, stage, subject } = input;

  const { data, provenance } = await planSchoolUnit({
    analytics: { ...analytics, contentScope: "shared" },
    grade,
    items,
    language,
    stage,
    subject,
  });

  const isRefused = ({ officialDomains, publisher }: (typeof data.sources)[number]) =>
    isRefusedPublisher({ publisher }) ||
    officialDomains.some((domain) => isRefusedPublisher({ url: `https://${domain}` }));

  return {
    ...data,
    model: provenance.model,
    promptVersion: provenance.promptVersion,
    runId: provenance.runId,
    sources: data.sources.filter((source) => !isRefused(source)),
  };
}
