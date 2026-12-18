import { ITEM_NUMBER, normalizeString } from "@zoonk/utils/string";
import { type ExamStructure } from "./blueprint-contract";

type Subject = ExamStructure["subjects"][number];

function toItemNumber(topic: string): string | null {
  const match = ITEM_NUMBER.exec(topic);
  return match ? match[0].trim().replace(/[.)]$/u, "") : null;
}

/** Each stored topic the reading skipped, by the read topic it follows. */
function findSkipped({ read, stored }: { read: string[]; stored: string[] }) {
  const readIndex = new Map(
    read.flatMap((topic, index) => {
      const number = toItemNumber(topic);
      return number ? [[number, index] as const] : [];
    }),
  );

  const indexOf = (topic?: string) => readIndex.get(toItemNumber(topic ?? "") ?? "");

  const skipped = stored.flatMap((topic, index) => {
    const number = toItemNumber(topic);

    if (!number || readIndex.has(number)) {
      return [];
    }

    const before = stored.slice(0, index).findLast((other) => indexOf(other) !== undefined);
    const after = stored.slice(index + 1).find((other) => indexOf(other) !== undefined);
    const [from, to] = [indexOf(before), indexOf(after)];

    return from !== undefined && to !== undefined && from < to ? [{ from, topic }] : [];
  });

  return Map.groupBy(skipped, ({ from }) => read[from] ?? "");
}

function withSkipped({ read, stored }: { read: Subject; stored: Subject }): Subject {
  const skipped = findSkipped({ read: read.topics, stored: stored.topics });

  if (skipped.size === 0) {
    return read;
  }

  const insert = (topics: string[]) =>
    topics.flatMap((topic) => [topic, ...(skipped.get(topic) ?? []).map((item) => item.topic)]);

  return {
    ...read,
    topics: insert(read.topics),
    ...(read.topicGroups && {
      topicGroups: read.topicGroups.map((group) => ({ ...group, topics: insert(group.topics) })),
    }),
  };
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
    const match = stored.find(
      (other) => normalizeString(other.name) === normalizeString(subject.name),
    );

    return match ? withSkipped({ read: subject, stored: match }) : subject;
  });
}
