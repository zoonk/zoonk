import { ITEM_NUMBER } from "@zoonk/utils/string";
import { toTopicKey } from "./topic-key";

type TopicHeading = { firstTopic: string; name: string };

type ReadTopic = { kept: boolean; text: string };

export type TopicGroup = { name: string; topics: string[] };

const MIN_GROUPS = 2;

type Start = { index: number; name: string };

/** In order, so two headings whose lists open with the same item ("Objetivo") each find their own. */
function findStarts({
  headings,
  topics,
}: {
  headings: readonly TopicHeading[];
  topics: readonly ReadTopic[];
}): Start[] {
  const keys = topics.map((topic) => toTopicKey(topic.text));

  const starts: Start[] = [];

  for (const { firstTopic, name } of headings) {
    const after = (starts.at(-1)?.index ?? -1) + 1;
    const index = keys.indexOf(toTopicKey(firstTopic), after);

    if (index !== -1 && name.trim()) {
      starts.push({ index, name: name.trim() });
    }
  }

  return starts;
}

/** Under two headings "Objetivo" is two topics, and a topic's name is all that tells it apart. */
function nameRepeated(groups: readonly TopicGroup[]): TopicGroup[] {
  const isRepeated = (topic: string) =>
    groups.filter((group) => group.topics.includes(topic)).length > 1;

  return groups.map(({ name, topics }) => ({
    name,
    topics: topics.map((topic) =>
      isRepeated(topic) ? `${name}: ${topic.replace(ITEM_NUMBER, "")}` : topic,
    ),
  }));
}

function listKept(topics: readonly ReadTopic[]): string[] {
  return [...new Set(topics.filter((topic) => topic.kept).map((topic) => topic.text))];
}

export function groupTopicsByHeading({
  headings,
  topics,
}: {
  headings: readonly TopicHeading[];
  topics: readonly ReadTopic[];
}): { groups: TopicGroup[]; topics: string[] } {
  const starts = findStarts({ headings, topics });

  const found = starts
    .map((start, position) => ({
      name: start.name,
      topics: listKept(topics.slice(start.index, starts[position + 1]?.index)),
    }))
    .filter((group) => group.topics.length > 0);

  if (found.length < MIN_GROUPS) {
    return { groups: [], topics: listKept(topics) };
  }

  const groups = nameRepeated(found);
  const ungrouped = listKept(topics.slice(0, starts[0]?.index));

  return {
    groups,
    topics: [...new Set([...ungrouped, ...groups.flatMap((group) => group.topics)])],
  };
}

export function getTopicHeadings(groups: readonly TopicGroup[] = []): Map<string, string> {
  return new Map(
    groups.flatMap((group) => group.topics.map((topic) => [topic, group.name] as const)),
  );
}
