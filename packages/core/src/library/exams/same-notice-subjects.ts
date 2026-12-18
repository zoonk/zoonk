import { type BlueprintContent } from "./blueprint-contract";
import { WORD_PATTERN, normalizeText } from "./passage-check";

type Mock = NonNullable<BlueprintContent["structure"]["mock"]>;

function toWordLine(name: string): string {
  return ` ${normalizeText(name).match(WORD_PATTERN)?.join(" ") ?? ""} `;
}

/** Whether one name says the other word for word, such as "Физика" and "Физика и астрономия". */
function isSameSubject(one: string, other: string): boolean {
  const [left, right] = [toWordLine(one), toWordLine(other)];

  return (
    left.trim() !== "" && right.trim() !== "" && (left.includes(right) || right.includes(left))
  );
}

/**
 * A re-read of the same notice can name a subject in other words ("Молекулярная физика и
 * термодинамика" for "Молекулярная физика"). Each new name maps to the one stored name it pairs with
 * alone, among the names only one reading has.
 */
function findRenames({ read, stored }: { read: string[]; stored: string[] }): Map<string, string> {
  const [newNames, oldNames] = [
    read.filter((name) => !stored.includes(name)),
    stored.filter((name) => !read.includes(name)),
  ];

  return new Map(
    newNames.flatMap((name) => {
      const matches = oldNames.filter((old) => isSameSubject(name, old));
      const [old] = matches;
      const isOnly = old && newNames.filter((other) => isSameSubject(other, old)).length === 1;

      return matches.length === 1 && old && isOnly ? [[name, old] as const] : [];
    }),
  );
}

function renameMock({
  mock,
  rename,
}: {
  mock: Mock | null;
  rename: (name: string) => string;
}): Mock | null {
  return (
    mock && {
      ...mock,
      sections: mock.sections.map((section) => ({
        ...section,
        ...(section.tasks && {
          tasks: section.tasks.map((task) => ({
            ...task,
            ...(task.subjects && { subjects: task.subjects.map((name) => rename(name)) }),
          })),
        }),
      })),
    }
  );
}

/**
 * Plans, words and skill graphs know an exam's subjects by name, so a re-read of the same notice keeps
 * each stored name its reading only words differently, and its tasks and topics follow.
 */
export function keepStoredSubjectNames({
  read,
  stored,
}: {
  read: BlueprintContent;
  stored: BlueprintContent;
}): BlueprintContent {
  const renames = findRenames({
    read: read.structure.subjects.map(({ name }) => name),
    stored: stored.structure.subjects.map(({ name }) => name),
  });

  if (renames.size === 0) {
    return read;
  }

  const rename = (name: string) => renames.get(name) ?? name;
  const { structure, topicFrequency } = read;

  return {
    ...read,
    structure: {
      ...structure,
      mock: renameMock({ mock: structure.mock, rename }),
      subjects: structure.subjects.map((subject) => ({
        ...subject,
        name: rename(subject.name),
        ...(subject.partOf && { partOf: rename(subject.partOf) }),
      })),
    },
    topicFrequency: topicFrequency.map((topic) => ({ ...topic, subject: rename(topic.subject) })),
  };
}
