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

/** An item's name without its number or what follows it: "3. Sociedades limitadas (Lei nº 10.406)". */
const ITEM_NAME = /^[^:(]+/u;

function toItemName(topic: string): string {
  const text = topic.replace(ITEM_NUMBER, "");
  return (ITEM_NAME.exec(text)?.[0] ?? text).trim();
}

/** "Conceito" under "2. Crime" and under "6. Títulos de crédito" is two topics, as under two headings. */
function listKept(topics: readonly ReadTopic[]): string[] {
  const kept = topics.filter((topic) => topic.kept).map((topic) => topic.text);

  const named = kept.map((text, index) => {
    const isRepeated = kept.indexOf(text) !== kept.lastIndexOf(text);

    const item =
      isRepeated && !ITEM_NUMBER.test(text)
        ? kept.slice(0, index).findLast((other) => ITEM_NUMBER.test(other))
        : undefined;

    return item ? `${toItemName(item)}: ${text}` : text;
  });

  return [...new Set(named)];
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
