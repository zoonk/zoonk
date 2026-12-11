import { type DomainShareFinding } from "@zoonk/ai/tasks/research/find-domain-shares";
import { listSubjectGroups } from "@zoonk/utils/exam-groups";
import { normalizeString } from "@zoonk/utils/string";
import { type BlueprintContent, type ExamStructure, MIN_HEADINGS } from "./blueprint-contract";
import { getNoticeQuestions, getPartSeats, listPartSeatSubjects } from "./subject-questions";

/**
 * What a share splits: a subject's headings, or the subjects a scored part seats when the reading
 * puts the part's domains at subject level. `subjects` are indexes into the structure's subjects.
 */
export type ShareUnit =
  | { headings: string[]; kind: "headings"; name: string; subject: number; total: number | null }
  | { headings: string[]; kind: "part"; name: string; subjects: number[]; total: number | null };

function listHeadingUnits(structure: ExamStructure): ShareUnit[] {
  return structure.subjects.flatMap((subject, index) => {
    const headings = (subject.topicGroups ?? []).map((group) => group.name);

    return headings.length >= MIN_HEADINGS
      ? [
          {
            headings,
            kind: "headings" as const,
            name: subject.name,
            subject: index,
            total: subject.questions,
          },
        ]
      : [];
  });
}

/** A part the mock seats whose subjects aren't all counted already, so a share can size them. */
function listPartUnits(structure: ExamStructure): ShareUnit[] {
  const parts = [...new Set(structure.subjects.flatMap((subject) => listSubjectGroups(subject)))];

  return parts.flatMap((part) => {
    const members = listPartSeatSubjects({ part, structure }).filter(
      (subject) => subject.name !== part,
    );

    const total = getPartSeats({ name: part, structure });

    const isOpen = members.some(
      (subject) => getNoticeQuestions({ part, structure, subject }) === null,
    );

    return members.length >= MIN_HEADINGS && total !== null && isOpen
      ? [
          {
            headings: members.map((subject) => subject.name),
            kind: "part" as const,
            name: part,
            subjects: members.map((subject) => structure.subjects.indexOf(subject)),
            total,
          },
        ]
      : [];
  });
}

export function listShareUnits(content: BlueprintContent): ShareUnit[] {
  return [...listHeadingUnits(content.structure), ...listPartUnits(content.structure)];
}

function holdsHeading({ heading, unit }: { heading: string; unit: ShareUnit }): boolean {
  return unit.headings.some((name) => normalizeString(name) === heading);
}

/**
 * The unit a finding's number names when that unit has its heading, else the one unit that has it:
 * a read can number a finding by the heading's row ("6. Statics") instead of its subject.
 */
export function findUnit({
  finding,
  units,
}: {
  finding: DomainShareFinding;
  units: readonly ShareUnit[];
}): number | null {
  const heading = normalizeString(finding.heading);
  const numbered = units[finding.subject - 1];

  if (numbered && holdsHeading({ heading, unit: numbered })) {
    return finding.subject - 1;
  }

  const holding = units.flatMap((unit, index) => (holdsHeading({ heading, unit }) ? [index] : []));
  return holding.length === 1 ? (holding[0] ?? null) : null;
}
