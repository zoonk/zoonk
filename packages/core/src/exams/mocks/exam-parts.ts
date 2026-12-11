import { listSubjectGroups } from "@zoonk/utils/exam-groups";
import { normalizeString } from "@zoonk/utils/string";
import { matchAreasToSubjects } from "../../exams/_utils/match-areas";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { findNamingSections, namesMatch } from "../_utils/name-match";
import { type SubjectShare } from "./mock-subject-shares";
import {
  isObjectiveSection,
  isQuestionSubject,
  listObjectiveSubjectParts,
} from "./written-subject";

type Subject = ExamStructure["subjects"][number];

function findExactSections({
  names,
  sections,
}: {
  names: readonly (string | null | undefined)[];
  sections: readonly string[];
}): string[] {
  const keys = new Set(names.flatMap((name) => (name ? [normalizeString(name)] : [])));
  return sections.filter((section) => keys.has(normalizeString(section)));
}

/** A choice's options sit the paper named after the choice ("Lengua Extranjera II"). */
function ownNames(subject: Subject): (string | null | undefined)[] {
  return [subject.shortName, subject.name, subject.choiceGroup];
}

/** The papers named after a subject, leaving out one that is another subject's by its exact name. */
function findOwnPapers({
  sections,
  structure,
  subject,
}: {
  sections: readonly string[];
  structure: Pick<ExamStructure, "subjects"> | null;
  subject: Subject;
}): string[] {
  const others = new Set(
    findExactSections({
      names: (structure?.subjects ?? [])
        .filter((other) => other.name !== subject.name)
        .flatMap((other) => ownNames(other)),
      sections,
    }),
  );

  return [subject.shortName, subject.name].flatMap((name) =>
    name ? sections.filter((section) => !others.has(section) && namesMatch(name, section)) : [],
  );
}

/**
 * Exact subject names identify standalone papers. Shared subjects can also sit in the other
 * parts the notice names, and a subject in several parts keeps the papers named after it ("Prova
 * escrita de Direito" next to the first phase's objective test).
 */
export function findSubjectSections({
  sections,
  structure,
  subject,
}: {
  sections: readonly string[];
  structure: Pick<ExamStructure, "subjects"> | null;
  subject: Subject;
}): string[] {
  const whole = structure?.subjects.find(
    (other) => other.name === subject.partOf && other.name !== subject.name,
  );

  const own = findExactSections({ names: ownNames(subject), sections });
  const groups = listSubjectGroups(subject);

  if (own.length > 0 && groups.length <= 1) {
    return own;
  }

  const partSections = [...own, ...groups.flatMap((part) => findPartSections({ part, sections }))];

  if (partSections.length > 0) {
    const found = new Set([
      ...partSections,
      ...(groups.length > 1 ? findOwnPapers({ sections, structure, subject }) : []),
    ]);

    return sections.filter((section) => found.has(section));
  }

  const inherited = findExactSections({
    names: [whole?.shortName, whole?.name, whole?.group],
    sections,
  });

  const loose = () =>
    [subject.shortName, subject.name, whole?.shortName, whole?.name]
      .flatMap((name) => (name ? [findNamingSections({ name, sections })] : []))
      .find((found) => found.length > 0);

  return inherited.length > 0 ? inherited : (loose() ?? []);
}

/** An area's sections as its subject's, or by the area's own name when no subject has it. */
export function findAreaSections({
  area,
  sections,
  structure,
}: {
  area: string;
  sections: readonly string[];
  structure: ExamStructure | null;
}): string[] {
  const subject = findSubject({ area, structure });

  if (subject) {
    return findSubjectSections({ sections, structure, subject });
  }

  const exact = findExactSections({ names: [area], sections });
  return exact.length > 0 ? exact : findNamingSections({ name: area, sections });
}

function findSubject({
  area,
  structure,
}: {
  area: string;
  structure: ExamStructure | null;
}): Subject | undefined {
  const subjects = structure?.subjects ?? [];
  const index = matchAreasToSubjects({ areas: [area], subjects }).get(area);
  return index === undefined ? undefined : subjects[index];
}

export function getObjectiveSectionNames(structure: ExamStructure | null): string[] {
  return (structure?.mock?.sections ?? [])
    .filter((section) => isObjectiveSection(section) && section.name.trim())
    .map((section) => section.name);
}

/**
 * Only subjects asked as questions sit in objective sections, so a written paper named like one
 * ("Prova discursiva", "Provas objetivas") can't claim it. When none of them is in any section,
 * every section asks all of them, as `mapAreasToSections` places areas.
 */
function mapSubjectsToSections(structure: ExamStructure | null): Map<string, string[]> {
  const sections = getObjectiveSectionNames(structure);

  const subjects = (structure?.subjects ?? []).filter(
    (subject) => structure && isQuestionSubject({ structure, subject }),
  );

  const own = new Map(
    subjects.map((subject) => [
      subject.name,
      findSubjectSections({ sections, structure, subject }),
    ]),
  );

  return [...own.values()].every((named) => named.length === 0)
    ? new Map(subjects.map((subject) => [subject.name, sections]))
    : own;
}

export function findPartSections({
  part,
  sections,
}: {
  part: string;
  sections: readonly string[];
}): string[] {
  const exact = findExactSections({ names: [part], sections });
  return exact.length > 0 ? exact : sections.filter((section) => namesMatch(part, section));
}

function partSitsInSections({
  allSections,
  asked,
  part,
}: {
  allSections: readonly string[];
  asked: readonly (string | null)[];
  part: string | null | undefined;
}): boolean {
  const named = part ? findPartSections({ part, sections: allSections }) : [];
  return named.length === 0 || named.some((name) => asked.includes(name));
}

export function getSittingShares({
  allSections,
  asked,
  shares,
}: {
  allSections: readonly string[];
  asked: readonly (string | null)[];
  shares: readonly SubjectShare[];
}): Set<SubjectShare> {
  return new Set(
    [...Map.groupBy(shares, ({ group }) => group)].flatMap(([part, members]) =>
      partSitsInSections({ allSections, asked, part }) ? members : [],
    ),
  );
}

function toSubjectParts({
  groupInSection = () => true,
  structure,
  subject,
}: {
  groupInSection?: (group: string | null) => boolean;
  structure: ExamStructure;
  subject: Subject;
}) {
  const groups = listObjectiveSubjectParts({ structure, subject }).filter((part) =>
    groupInSection(part),
  );

  return [subject.name, ...groups, subject.partOf].filter((name) => typeof name === "string");
}

/** A mock section's own name and the subjects it asks; undefined for an unnamed one, the whole exam. */
export function listSectionParts({
  section,
  structure,
}: {
  section: string | null;
  structure: ExamStructure | null;
}): string[] | undefined {
  if (!section) {
    return undefined;
  }

  const sections = mapSubjectsToSections(structure);

  if (!structure) {
    return [section];
  }

  const asked = structure.subjects.filter((subject) =>
    sections.get(subject.name)?.includes(section),
  );

  const sectionNames = getObjectiveSectionNames(structure);

  return [
    section,
    ...asked.flatMap((subject) =>
      toSubjectParts({
        groupInSection: (part) =>
          partSitsInSections({ allSections: sectionNames, asked: [section], part }),
        structure,
        subject,
      }),
    ),
  ];
}

/** The sections a plan area's questions sit in, as its subject's when one has it. */
export function listAreaSections({
  area,
  structure,
}: {
  area: string;
  structure: ExamStructure | null;
}): string[] {
  const subject = findSubject({ area, structure });

  if (!subject) {
    return findAreaSections({ area, sections: getObjectiveSectionNames(structure), structure });
  }

  return mapSubjectsToSections(structure).get(subject.name) ?? [];
}

/** A plan area's subject and the sections that ask it, so its skills write the formats asked there. */
export function listAreaParts({
  area,
  structure,
}: {
  area: string;
  structure: ExamStructure | null;
}): string[] {
  const subject = findSubject({ area, structure });
  const sections = listAreaSections({ area, structure });

  return [
    area,
    ...(subject && structure ? toSubjectParts({ structure, subject }) : []),
    ...sections,
  ];
}
