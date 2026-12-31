import { type TaskCodeChecks } from "@/lib/types";
import { type TopicName } from "@zoonk/ai/tasks/schools/name-topics";
import { normalizeString } from "@zoonk/utils/string";

export type NameTopicsExpected = {
  /** Pictures that would be wrong beside a topic, by its place in the list, from 0. */
  avoid?: Record<number, readonly string[]>;
  /** A word a name must keep to be told from its neighbors, by the topic's place. Any of them will do. */
  keep?: Record<number, readonly string[]>;
};

const LONGEST = 8;
const MOST_ALIKE = 3;

/** The act of learning it, in the three languages the cases are in, or a code. */
const NOT_A_NAME =
  /^(?:understand|students?|demonstrate|identify|compreender|identificar|os alunos|comprender|los alumnos)\b|\b[A-Z]{2}\d{2}[A-Z]{2}\d{2}\b|\d+\.[A-Z]{1,3}\.\d/iu;

const listAlike = (values: readonly string[]) =>
  [...Map.groupBy(values, (value) => value)].map(([value, { length }]) => ({ length, value }));

export const checkNameTopics: TaskCodeChecks<NameTopicsExpected> = ({ output, testCase }) => {
  const topics = JSON.parse(output) as (TopicName | null)[];
  const { avoid = {}, keep = {} } = testCase.expected ?? {};
  const names = topics.map((topic) => topic?.name ?? "");
  const pictures = topics.map((topic) => topic?.picture ?? null);
  const drawn = pictures.flatMap((picture) => picture ?? []);

  const checks = [
    names.flatMap((name, index) => (name ? [] : [`Topic ${index + 1} has no name.`])),
    pictures.flatMap((picture, index) =>
      picture ? [] : [`Topic ${index + 1} has no picture from the list.`],
    ),
    names
      .filter((name) => name.split(" ").length > LONGEST || NOT_A_NAME.test(name))
      .map((name) => `"${name}" isn't what a teacher calls it.`),
    listAlike(names.map((name) => normalizeString(name)))
      .filter(({ length }) => length > 1)
      .map(({ length, value }) => `${length} topics are called "${value}".`),
    listAlike(drawn)
      .filter(({ length }) => length > MOST_ALIKE)
      .map(({ length, value }) => `${length} topics wear the same ${value}.`),
    Object.entries(avoid).flatMap(([index, wrong]) => {
      const picture = pictures[Number(index)];

      return picture && wrong.includes(picture)
        ? [`"${names[Number(index)]}" wears a ${picture}.`]
        : [];
    }),
    Object.entries(keep).flatMap(([index, words]) => {
      const name = normalizeString(names[Number(index)] ?? "");

      return words.some((word) => name.includes(normalizeString(word)))
        ? []
        : [`"${names[Number(index)]}" lost what tells it apart (${words.join(" or ")}).`];
    }),
  ];

  return {
    passed: checks.filter(({ length }) => length === 0).length,
    problems: checks.flat(),
    total: checks.length,
  };
};
