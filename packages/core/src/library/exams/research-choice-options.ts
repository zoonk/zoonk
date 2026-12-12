import "server-only";
import { findChoiceOptions } from "@zoonk/ai/tasks/research/find-choice-options";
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

  const { data } = await findChoiceOptions({
    ...lookup,
    analytics,
    today: new Date().toISOString().slice(0, "YYYY-MM-DD".length),
  });

  return {
    board: data.board,
    edition: data.edition,
    examBlueprintId,
    options: data.options,
    source: data.source,
  };
}
