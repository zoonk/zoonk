import "server-only";
import { findTargetCutoff } from "@zoonk/ai/tasks/research/find-target-cutoff";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type ResearchAnalytics } from "../../library/sources/research-analytics";
import { findTargetCutoffLookup } from "./target-cutoff-research";

export async function researchTargetCutoff({
  analytics,
  goalId,
}: {
  analytics: ResearchAnalytics;
  goalId: string;
}) {
  const now = new Date();
  const today = toIsoDay(now);
  const lookup = await findTargetCutoffLookup({ goalId, year: now.getUTCFullYear() });

  if (!lookup) {
    return;
  }

  const { data, provenance } = await findTargetCutoff({
    analytics,
    course: lookup.course,
    exam: lookup.exam,
    institution: lookup.institution,
    position: lookup.position,
    today,
  });

  return { finding: data, lookup, provenance };
}
