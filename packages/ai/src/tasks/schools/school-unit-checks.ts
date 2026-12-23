import { normalizeString } from "@zoonk/utils/string";
import { type CurriculumItem } from "../_utils/lesson-curriculum";
import { type SchoolUnit, type SchoolUnitItem } from "./school-unit-schema";

const WORD = /[\p{L}\p{M}\p{N}]+/gu;
/** Shorter words join the others ("and", "das", "para") and ask nothing by themselves. */
const MEANINGFUL_LETTERS = 5;
const MAX_LESSON_SKILLS = 2;

function toWords(text: string): string[] {
  return normalizeString(text).match(WORD) ?? [];
}

/** The words of the official text that no part quotes, so nobody was asked to teach them. */
function findUnquotedWords({ item, parts }: { item: CurriculumItem; parts: string[] }): string[] {
  const quoted = new Set(parts.flatMap((part) => toWords(part)));

  return [...new Set(toWords(item.text))].filter(
    (word) => word.length >= MEANINGFUL_LETTERS && !quoted.has(word),
  );
}

function findItemFlaws({
  item,
  lessonCount,
  planned,
}: {
  item: CurriculumItem;
  lessonCount: number;
  planned: readonly SchoolUnitItem[];
}): string[] {
  const [entry] = planned;

  if (!entry || planned.length !== 1) {
    return [`${item.code} must appear in \`items\` exactly once.`];
  }

  const text = normalizeString(item.text);
  const unquoted = findUnquotedWords({ item, parts: entry.parts.map(({ asks }) => asks) });

  const partFlaws = entry.parts.flatMap(({ asks, inClass, lesson }) => [
    ...(text.includes(normalizeString(asks))
      ? []
      : [`${item.code}: "${asks}" isn't copied from the official text.`]),
    ...(lesson !== null || inClass
      ? []
      : [`${item.code}: "${asks}" is taught in no lesson and no class.`]),
    ...(lesson === null || (lesson >= 1 && lesson <= lessonCount)
      ? []
      : [`${item.code}: "${asks}" points at lesson ${lesson}, which doesn't exist.`]),
  ]);

  return [
    ...partFlaws,
    ...(unquoted.length > 0
      ? [`${item.code}: no part holds these words of the official text: ${unquoted.join(", ")}.`]
      : []),
  ];
}

/**
 * An item is answered through its skills, so one no lesson teaches would leave the item unwritten.
 * A skill of an item nobody can learn on a screen is taught by its class alone.
 */
function findSkillFlaws({ items, lessons }: SchoolUnit): string[] {
  const itemSkills = new Set(items.flatMap(({ skills }) => skills));

  return [
    ...items.flatMap(({ code, parts, skills }) => {
      const taught = new Set(
        parts.flatMap(({ lesson }) => (lesson === null ? [] : (lessons[lesson - 1]?.skills ?? []))),
      );

      const untaught = taught.size > 0 ? skills.filter((skill) => !taught.has(skill)) : [];

      return [
        ...(skills.length > 0 ? [] : [`${code} has no skill.`]),
        ...untaught.map((skill) => `${code}: no lesson for it teaches the skill "${skill}".`),
      ];
    }),
    ...lessons.flatMap(({ skills, title }) =>
      skills
        .filter((skill) => !itemSkills.has(skill))
        .map((skill) => `"${title}" teaches "${skill}", which is no item's skill.`),
    ),
  ];
}

/**
 * What a unit planned from the official list leaves out or gets wrong. A unit with any flaw is
 * refused: a piece of the text lost here would be taught nowhere, and nobody would know.
 */
export function findUnitFlaws({
  items,
  unit,
}: {
  items: readonly CurriculumItem[];
  unit: SchoolUnit;
}): string[] {
  const codes = new Set(items.map(({ code }) => code));

  const taught = new Set(
    unit.items.flatMap(({ parts }) => parts.flatMap(({ lesson }) => lesson ?? [])),
  );

  return [
    ...items.flatMap((item) =>
      findItemFlaws({
        item,
        lessonCount: unit.lessons.length,
        planned: unit.items.filter(({ code }) => code === item.code),
      }),
    ),
    ...unit.items
      .filter(({ code }) => !codes.has(code))
      .map(({ code }) => `${code} isn't one of the official items.`),
    ...findSkillFlaws(unit),
    ...unit.lessons.flatMap(({ skills, title }, index) => [
      ...(taught.has(index + 1) ? [] : [`"${title}" teaches no part of any item.`]),
      ...(skills.length > 0 && skills.length <= MAX_LESSON_SKILLS
        ? []
        : [`"${title}" must have 1 or 2 skills.`]),
    ]),
  ];
}
