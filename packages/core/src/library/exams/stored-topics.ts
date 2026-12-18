import { ITEM_NUMBER, normalizeString } from "@zoonk/utils/string";
import { type ExamStructure } from "./blueprint-contract";
import { toTopicKey } from "./topic-key";

type Subject = ExamStructure["subjects"][number];

type Skipped = { anchor: number; group: string | null; number: number[]; topic: string };

function toItemNumber(topic: string): number[] | null {
  const match = ITEM_NUMBER.exec(topic);
  return match ? (match[0].match(/\d+/gu) ?? []).map(Number) : null;
}

function compareNumbers(first: number[], second: number[]): number {
  const index = first.findIndex((part, position) => part !== second[position]);

  if (index === -1) {
    return first.length - second.length;
  }

  return (first[index] ?? -1) - (second[index] ?? -1);
}

/** Numbers that repeat, as when each heading counts from 1, say nothing about where an item sits. */
function toNumberIndex(topics: string[]): Map<string, number> | null {
  const numbers = topics.flatMap((topic, index) => {
    const number = toItemNumber(topic);
    return number ? [[number.join("."), index] as const] : [];
  });

  const index = new Map(numbers);
  return index.size === numbers.length ? index : null;
}

function findGroup(subject: Subject, topic: string): string | null {
  return subject.topicGroups?.find((group) => group.topics.includes(topic))?.name ?? null;
}

/**
 * Whether a skipped item fits where it goes in the reading's headings: right after its anchor in
 * its own heading, or first in its heading when the anchor ends the heading before it.
 */
function fitsGroups({ read, skipped }: { read: Subject; skipped: Skipped }): boolean {
  const groups = read.topicGroups ?? [];

  if (groups.length === 0) {
    return true;
  }

  const anchor = read.topics[skipped.anchor] ?? "";
  const position = groups.findIndex((group) => group.name === skipped.group);
  const own = groups[position];

  return Boolean(
    own &&
    (own.topics.includes(anchor) ||
      (position > 0 && groups[position - 1]?.topics.at(-1) === anchor)),
  );
}

/** Each stored topic the reading skipped between two items it copied, in numeric order. */
function findSkipped({ read, stored }: { read: Subject; stored: Subject }): Skipped[] {
  const readIndex = toNumberIndex(read.topics);
  const storedIndex = toNumberIndex(stored.topics);

  if (!readIndex || !storedIndex) {
    return [];
  }

  const readNumbers = read.topics.map((topic) => toItemNumber(topic));
  const readKeys = new Set(read.topics.map((topic) => toTopicKey(topic)));

  const indexOf = (topic?: string) =>
    topic === undefined ? undefined : readIndex.get(toItemNumber(topic)?.join(".") ?? "");

  return stored.topics.flatMap((topic, index) => {
    const number = toItemNumber(topic);

    if (!number || indexOf(topic) !== undefined || readKeys.has(toTopicKey(topic))) {
      return [];
    }

    const from = indexOf(
      stored.topics.slice(0, index).findLast((other) => indexOf(other) !== undefined),
    );

    const to = indexOf(
      stored.topics.slice(index + 1).find((other) => indexOf(other) !== undefined),
    );

    const low = from === undefined ? null : readNumbers[from];
    const high = to === undefined ? null : readNumbers[to];

    if (from === undefined || to === undefined || !low || !high) {
      return [];
    }

    if (compareNumbers(low, number) >= 0 || compareNumbers(number, high) >= 0) {
      return [];
    }

    const anchor = readNumbers
      .slice(from, to)
      .findLastIndex((other) => other !== null && compareNumbers(other, number) < 0);

    const skipped = { anchor: from + anchor, group: findGroup(stored, topic), number, topic };
    return fitsGroups({ read, skipped }) ? [skipped] : [];
  });
}

function withSkipped({ read, stored }: { read: Subject; stored: Subject }): Subject {
  const skipped = findSkipped({ read, stored }).toSorted((first, second) =>
    compareNumbers(first.number, second.number),
  );

  if (skipped.length === 0) {
    return read;
  }

  const after = (anchor: string, group?: string) =>
    skipped
      .filter((item) => read.topics[item.anchor] === anchor && (!group || item.group === group))
      .map((item) => item.topic);

  return {
    ...read,
    topics: read.topics.flatMap((topic) => [topic, ...after(topic)]),
    ...(read.topicGroups && {
      topicGroups: read.topicGroups.map((group, position) => {
        const previous = read.topicGroups?.[position - 1]?.topics.at(-1);
        const first = previous ? after(previous, group.name) : [];
        const topics = group.topics.flatMap((topic) => [topic, ...after(topic, group.name)]);
        return { ...group, topics: [...first, ...topics] };
      }),
    }),
  };
}

function toScope(subject: Subject): string {
  return JSON.stringify([normalizeString(subject.name), (subject.onlyFor ?? []).toSorted()]);
}

/**
 * A reading skips a syllabus item now and then, a different one each run, such as the ЕГЭ physics
 * codifier's item right after a page break. On the same notice, a stored numbered topic the reading
 * skipped between two items it copied keeps its place. One before the reading's first item or past
 * its last isn't kept, so a re-read still cuts a list that ran into another syllabus.
 */
export function keepSkippedTopics({
  read,
  stored,
}: {
  read: Subject[];
  stored: Subject[];
}): Subject[] {
  return read.map((subject) => {
    const [match, ...others] = stored.filter((other) => toScope(other) === toScope(subject));
    return match && others.length === 0 ? withSkipped({ read: subject, stored: match }) : subject;
  });
}
