import "server-only";
import { findChoiceOptions } from "@zoonk/ai/tasks/research/find-choice-options";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type ResearchAnalytics } from "../sources/research-analytics";
import { findChoiceOptionsLookup } from "./record-choice-options";

export async function researchChoiceOptions({
  analytics,
  examBlueprintId,
}: {
  analytics: ResearchAnalytics;
  examBlueprintId: string;
}) {
  const lookup = await findChoiceOptionsLookup({ examBlueprintId });

  if (!lookup) {
    return;
  }

  const { data } = await findChoiceOptions({ ...lookup, analytics, today: toIsoDay(new Date()) });

  return { board: data.board, examBlueprintId, options: data.options, source: data.source };
}
