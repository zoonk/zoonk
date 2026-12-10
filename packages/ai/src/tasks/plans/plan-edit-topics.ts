import { normalizeString } from "@zoonk/utils/string";
import { decodeHtmlEntities } from "../_utils/html-entities";
import { matchAreas } from "./plan-edit-areas";

/** A request adds a handful of topics; more is a new goal, not a change to this plan. */
const MAX_TOPICS = 4;

/** `area` is null when the topic belongs to none of the plan's. */
export type PlanEditTopic = { area: string | null; description: string; name: string };

function cleanText(text: string): string {
  return decodeHtmlEntities(text).replaceAll(/\s+/gu, " ").trim();
}

export function toTopicsOperation({
  areas,
  topics,
}: {
  areas: readonly string[];
  topics: readonly PlanEditTopic[];
}): { kind: "addTopics"; topics: PlanEditTopic[] } | null {
  const cleaned = topics
    .map((topic) => ({
      area: matchAreas({ areas, values: topic.area ? [topic.area] : [] })[0] ?? null,
      description: cleanText(topic.description),
      name: cleanText(topic.name),
    }))
    .filter((topic) => topic.name.length > 0)
    .filter(
      (topic, index, all) =>
        all.findIndex((other) => normalizeString(other.name) === normalizeString(topic.name)) ===
        index,
    )
    .slice(0, MAX_TOPICS);

  return cleaned.length > 0 ? { kind: "addTopics", topics: cleaned } : null;
}
