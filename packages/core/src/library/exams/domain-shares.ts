import {
  type DomainShareFinding,
  type DomainShareSubject,
} from "@zoonk/ai/tasks/research/find-domain-shares";
import { normalizeString } from "@zoonk/utils/string";
import {
  type BlueprintContent,
  type BlueprintTopicGroup,
  type PartShare,
} from "./blueprint-contract";
import { type ExtractionDocument } from "./blueprint-passages";
import { type ShareUnit, findUnit, listShareUnits } from "./domain-share-units";
import { findQuotedEntries, statesNumber } from "./passage-check";

type Subject = BlueprintContent["structure"]["subjects"][number];
type Range = { max: number; min: number };

/** How far stated percentages may miss 100 together, since each is rounded ("≈26%"). */
const PERCENT_SLACK = 5;
const WHOLE = 100;

type CheckedShare = {
  basis: NonNullable<BlueprintTopicGroup["basis"]>;
  citation: NonNullable<BlueprintTopicGroup["citation"]>;
  percent: Range | null;
  questions: Range | null;
};

/** What the share read asks about, numbered as it numbers them. */
export function listShareSubjects(content: BlueprintContent): DomainShareSubject[] {
  return listShareUnits(content).map(({ headings, name }) => ({ headings, name }));
}

function toStatedRange({ passage, range }: { passage: string; range: Range | null }) {
  const isStated =
    range !== null &&
    range.min >= 0 &&
    range.min <= range.max &&
    statesNumber({ passage, value: range.min }) &&
    statesNumber({ passage, value: range.max });

  return isStated ? range : null;
}

function checkInDocument({
  document,
  finding,
  headings,
}: {
  document: ExtractionDocument;
  finding: DomainShareFinding;
  headings: readonly string[];
}): CheckedShare | null {
  const { passage } = finding;

  if (!document.text) {
    return null;
  }

  const heading = normalizeString(finding.heading);

  const entries = findQuotedEntries({ names: headings, passage, text: document.text }).filter(
    ({ name }) => normalizeString(name) === heading,
  );

  const statedIn = (range: Range | null) =>
    entries.map(({ entry }) => toStatedRange({ passage: entry, range })).find(Boolean) ?? null;

  const percent = statedIn(finding.percent);
  const questions = statedIn(finding.questions);

  return percent || questions
    ? {
        basis: finding.basis,
        citation: { passage, sourceId: document.sourceId },
        percent,
        questions,
      }
    : null;
}

/**
 * The finding's numbers from its heading's own entry where a page holds its passage, so a number
 * beside another heading ("Geometry 20%") can't become this heading's. The document it names comes
 * first; a read can name the wrong one of two that print the same table. A heading other units
 * also have is checked only in the document named, so one discipline's "Statics" can't be read
 * from another discipline's table.
 */
function toCheckedShare({
  documents,
  finding,
  headings,
  isShared,
}: {
  documents: readonly ExtractionDocument[];
  finding: DomainShareFinding;
  headings: readonly string[];
  isShared: boolean;
}): CheckedShare | null {
  const named = documents[finding.document - 1];
  const others = isShared ? [] : documents.filter((document) => document !== named);
  const ordered = named ? [named, ...others] : others;

  for (const document of ordered) {
    const checked = checkInDocument({ document, finding, headings });

    if (checked) {
      return checked;
    }
  }

  return null;
}

function midpoint(range: Range): number {
  return (range.min + range.max) / 2;
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function fitsWhole(percents: readonly Range[]): boolean {
  const low = sum(percents.map((range) => range.min)) - PERCENT_SLACK;
  const high = sum(percents.map((range) => range.max)) + PERCENT_SLACK;
  return low <= WHOLE && WHOLE <= high;
}

function fitsCount({ counts, total }: { counts: readonly Range[]; total: number | null }): boolean {
  return (
    total === null ||
    (sum(counts.map((range) => range.min)) <= total &&
      total <= sum(counts.map((range) => range.max)))
  );
}

type Scale = "percent" | "questions";

/**
 * Percentages when every heading has one, else question counts; null unless the whole unit is
 * covered one way, on one basis, and the numbers fit it.
 */
function chooseScale({
  shares,
  total,
}: {
  shares: readonly CheckedShare[];
  total: number | null;
}): Scale | null {
  if (new Set(shares.map((share) => share.basis)).size !== 1) {
    return null;
  }

  const percents = shares.flatMap((share) => (share.percent ? [share.percent] : []));
  const counts = shares.flatMap((share) => (share.questions ? [share.questions] : []));

  if (percents.length === shares.length) {
    return fitsWhole(percents) ? "percent" : null;
  }

  if (counts.length === shares.length) {
    return fitsCount({ counts, total }) ? "questions" : null;
  }

  return null;
}

function toWeight({ scale, share }: { scale: Scale; share: CheckedShare }): number {
  const range = scale === "percent" ? share.percent : share.questions;
  return range ? midpoint(range) : 0;
}

type KeptShare = CheckedShare & { share: number };

type UnitShares = { kept: KeptShare[] | null; miss: string | null };

function findShare({
  documents,
  findings,
  heading,
  shared,
  unit,
}: {
  documents: readonly ExtractionDocument[];
  findings: readonly DomainShareFinding[];
  heading: string;
  shared: ReadonlySet<string>;
  unit: ShareUnit;
}): CheckedShare | null {
  const name = normalizeString(heading);
  const isShared = shared.has(name);

  return (
    findings
      .filter((finding) => normalizeString(finding.heading) === name)
      .map((finding) => toCheckedShare({ documents, finding, headings: unit.headings, isShared }))
      .find(Boolean) ?? null
  );
}

/**
 * The unit's shares in heading order, normalized, or null with why when the read named any of its
 * headings but code couldn't keep them all. A reason holds the unit's number and counts only, never
 * a subject's or heading's name, since a learner's private reading reaches the logs through it.
 */
function readUnitShares({
  documents,
  findings,
  number,
  shared,
  unit,
}: {
  documents: readonly ExtractionDocument[];
  findings: readonly DomainShareFinding[];
  number: number;
  shared: ReadonlySet<string>;
  unit: ShareUnit;
}): UnitShares {
  const named = new Set(findings.map((finding) => normalizeString(finding.heading)));
  const namedCount = unit.headings.filter((heading) => named.has(normalizeString(heading))).length;
  const headingCount = unit.headings.length;

  const found = unit.headings.map((heading) =>
    findShare({ documents, findings, heading, shared, unit }),
  );

  const shares = found.filter((share) => share !== null);
  const unchecked = headingCount - shares.length;
  const scale = unchecked === 0 ? chooseScale({ shares, total: unit.total }) : null;
  const weights = scale ? shares.map((share) => toWeight({ scale, share })) : [];
  const total = sum(weights);

  if (scale && total > 0) {
    return {
      kept: shares.map((share, index) => ({ ...share, share: (weights[index] ?? 0) / total })),
      miss: null,
    };
  }

  const where = `share subject ${number}`;

  if (namedCount === 0) {
    return { kept: null, miss: null };
  }

  if (namedCount < headingCount) {
    return {
      kept: null,
      miss: `${where}: the read named ${namedCount} of ${headingCount} headings`,
    };
  }

  return {
    kept: null,
    miss:
      unchecked > 0
        ? `${where}: ${unchecked} of ${headingCount} headings have no stated number where their quoted passage sits`
        : `${where}: the shares mix marks and questions, or don't add up to the whole`,
  };
}

/** Headings more than one unit has, such as "Statics" in two disciplines' sections. */
function findSharedHeadings(units: readonly ShareUnit[]): Set<string> {
  const counts = Map.groupBy(
    units.flatMap((unit) => [...new Set(unit.headings.map((heading) => normalizeString(heading)))]),
    (heading) => heading,
  );

  return new Set([...counts].filter(([, all]) => all.length > 1).map(([heading]) => heading));
}

function withHeadingShares({ kept, subject }: { kept: KeptShare[]; subject: Subject }): Subject {
  return {
    ...subject,
    topicGroups: (subject.topicGroups ?? []).map((group, index) => {
      const share = kept[index];

      return share
        ? {
            ...group,
            basis: share.basis,
            citation: share.citation,
            ...(share.questions && { questions: share.questions }),
            share: share.share,
          }
        : group;
    }),
  };
}

function withPartShare({
  part,
  share,
  subject,
}: {
  part: string;
  share: KeptShare;
  subject: Subject;
}): Subject {
  const entry: PartShare = {
    basis: share.basis,
    citation: share.citation,
    part,
    ...(share.questions && { questions: share.questions }),
    share: share.share,
  };

  return {
    ...subject,
    partShares: [...(subject.partShares ?? []).filter((item) => item.part !== part), entry],
  };
}

function writeUnitShares({
  kept,
  subjects,
  unit,
}: {
  kept: KeptShare[];
  subjects: Subject[];
  unit: ShareUnit;
}): Subject[] {
  if (unit.kind === "headings") {
    return subjects.map((subject, index) =>
      index === unit.subject ? withHeadingShares({ kept, subject }) : subject,
    );
  }

  return subjects.map((subject, index) => {
    const share = kept[unit.subjects.indexOf(index)];
    return share ? withPartShare({ part: unit.name, share, subject }) : subject;
  });
}

/**
 * Takes the read shares every heading of a unit has (a subject's headings, or the subjects a scored
 * part seats), each checked against the passage it quotes, as midpoints of their ranges normalized
 * within the unit. A unit left partly covered keeps no shares; `unkept` says why for each unit the
 * read named any heading of, by the unit's number and counts.
 */
export function applyDomainShares({
  content,
  documents,
  findings,
}: {
  content: BlueprintContent;
  documents: readonly ExtractionDocument[];
  findings: readonly DomainShareFinding[];
}): { content: BlueprintContent; unkept: string[] } {
  const units = listShareUnits(content);
  const owners = findings.map((finding) => findUnit({ finding, units }));
  const shared = findSharedHeadings(units);

  const read = units.map((unit, index) =>
    readUnitShares({
      documents,
      findings: findings.filter((_, position) => owners[position] === index),
      number: index + 1,
      shared,
      unit,
    }),
  );

  const subjects = units.reduce(
    (current, unit, index) => {
      const kept = read[index]?.kept;
      return kept ? writeUnitShares({ kept, subjects: current, unit }) : current;
    },
    [...content.structure.subjects],
  );

  return {
    content: { ...content, structure: { ...content.structure, subjects } },
    unkept: read.flatMap(({ miss }) => (miss ? [miss] : [])),
  };
}
