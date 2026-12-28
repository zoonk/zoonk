import { isInPart, listSubjectGroups } from "@zoonk/utils/exam-groups";
import { sumKnown } from "../../exams/_utils/sum-known";
import { listCountedSubjects } from "../../exams/choices/choice-groups";
import { type ExamStructure, type ScoredPart } from "./blueprint-contract";
import { coversPlace } from "./final-share-cover";
import { type ShareTerm, listTermWeights, splitTerm } from "./final-share-weights";
import { getPartMaxPoints } from "./part-points";
import { listSubjectParts } from "./subject-membership";
import { type SubjectPlace, listScoredSubjectPlaces, listSubjectPlaces } from "./subject-places";
import { findQualifyingPlace } from "./subject-questions";

type Subject = ExamStructure["subjects"][number];

const PERCENT = 100;

const SCALED_METHODS: ReadonlySet<string> = new Set(["itemResponseTheory", "scaled"]);

export function listQualifyingParts({
  structure,
  subject,
}: {
  structure: ExamStructure;
  subject: Subject;
}): ScoredPart[] {
  const parts = listSubjectParts(subject).map((part) =>
    findQualifyingPlace({ part, structure, subject }),
  );

  return parts.every((part) => part !== undefined) ? [...new Set(parts)] : [];
}

/** A qualifying test's subject adds nothing to the final score, but its minimum can eliminate. */
export function isQualifyingSubject({
  structure,
  subject,
}: {
  structure: ExamStructure;
  subject: Subject;
}): boolean {
  return listQualifyingParts({ structure, subject }).length > 0;
}

/** The share of its points a test's minimum asks; all of them when the notice gives none. */
function getPassShare({ part, structure }: { part: ScoredPart; structure: ExamStructure }) {
  const { minimum } = part;

  if (!minimum) {
    return 1;
  }

  if (minimum.unit === "percent") {
    return Math.min(1, minimum.value / PERCENT);
  }

  const max = getPartMaxPoints({ marking: structure.mock?.scoring.marking ?? [], part });
  return max ? Math.min(1, minimum.value / max) : 1;
}

function getTermMembers({
  parts,
  places,
  structure,
}: {
  parts: readonly string[];
  places: ReadonlyMap<Subject, SubjectPlace[]>;
  structure: ExamStructure;
}) {
  const coveredPlaces = (subject: Subject) =>
    places.get(subject)?.filter(({ part }) => coversPlace({ part, parts, subject })) ?? [];

  return [...places.keys()].flatMap((subject) => {
    const own = coveredPlaces(subject);
    const parent = structure.subjects.find((member) => member.name === subject.partOf);
    const inherits = listSubjectGroups(subject).length === 0;

    const nested =
      inherits && parent && coveredPlaces(parent).length > 0 ? (places.get(subject) ?? []) : [];

    const covered = own.length > 0 ? own : nested;

    return covered.length > 0 ? [{ places: covered, subject }] : [];
  });
}

function listShareTerms({
  counted,
  places,
  structure,
}: {
  counted: ReadonlySet<Subject>;
  places: ReadonlyMap<Subject, SubjectPlace[]>;
  structure: ExamStructure;
}): ShareTerm[] {
  return (structure.mock?.scoring.finalShares ?? []).map(({ parts, share }) => {
    const members = getTermMembers({ parts, places, structure });
    return { counted: members.filter(({ subject }) => counted.has(subject)), members, share };
  });
}

function splitShareTerms(structure: ExamStructure) {
  const scoring = structure.subjects.filter(
    (subject) => !isQualifyingSubject({ structure, subject }),
  );

  const counted = new Set(listCountedSubjects(structure));

  const places = new Map(
    scoring.map((subject) => [subject, listScoredSubjectPlaces({ structure, subject })]),
  );

  const terms = listShareTerms({ counted, places, structure });
  const weights = listTermWeights({ subjects: scoring, terms });

  const contributions = terms.map((term) =>
    splitTerm({ term, weights: weights.get(term) ?? new Map() }),
  );

  return { contributions, counted, places, scoring, terms };
}

/** What each subject takes of each final-score term, in the order of `finalShares`. */
export function listTermShares(structure: ExamStructure): ReadonlyMap<Subject, number | null>[] {
  return splitShareTerms(structure).contributions;
}

/**
 * Each subject's share of the final score, split by points within each stated share and within what
 * no stated share covers. A qualifying test's subjects get 0; null where an uncovered subject's
 * points are unknown.
 */
export function listSubjectShares(
  structure: ExamStructure,
  { requireKnownTotal = false } = {},
): (number | null)[] {
  const { contributions, counted, places, scoring, terms } = splitShareTerms(structure);

  const uncovered = scoring.filter((subject) =>
    contributions.every((shares) => !shares.has(subject)),
  );

  const ownWeights = uncovered.filter((subject) => subject.weight !== null);
  const other = uncovered.filter((subject) => subject.weight === null);

  const rest = Math.max(
    0,
    1 -
      terms.reduce((sum, term) => sum + term.share, 0) -
      ownWeights.reduce((sum, subject) => sum + (subject.weight ?? 0), 0),
  );

  // A scaled score gives a question no fixed worth, so its papers' question counts don't add up with
  // the points of a test that has them, such as an essay worth 1,000: then none has a share.
  const valued = other.flatMap((subject) =>
    (places.get(subject) ?? []).filter((place) => place.points !== null),
  );

  const mixesUnits =
    SCALED_METHODS.has(structure.mock?.scoring.method ?? "raw") &&
    new Set(valued.map((place) => place.unvalued)).size > 1;

  const points = new Map(
    scoring.map((subject) => [
      subject,
      mixesUnits && other.includes(subject)
        ? null
        : sumKnown(places.get(subject)?.map((place) => place.points) ?? []),
    ]),
  );

  // Relative points can guide study even when the notice omits a paper’s maximum.
  const unknownTotal =
    requireKnownTotal &&
    other.some((subject) => counted.has(subject) && points.get(subject) === null);

  const total = other.reduce(
    (sum, subject) => sum + (counted.has(subject) ? (points.get(subject) ?? 0) : 0),
    0,
  );

  const getUncoveredShare = (subject: Subject): number | null => {
    const own = points.get(subject) ?? null;

    return (
      subject.weight ?? (!unknownTotal && own !== null && total > 0 ? (rest * own) / total : null)
    );
  };

  // A subject counted inside an uncovered parent takes the parent's share by its points, weighted or not.
  const getNestedShare = (subject: Subject, parent: Subject): number | null => {
    const own = points.get(subject) ?? null;
    const pool = points.get(parent) ?? null;
    const share = getUncoveredShare(parent);
    return own !== null && pool && share !== null ? (share * own) / pool : null;
  };

  return structure.subjects.map((subject) => {
    if (!places.has(subject)) {
      return 0;
    }

    const shares = contributions.flatMap((term) => term.get(subject) ?? []);

    if (contributions.some((term) => term.has(subject))) {
      return shares.length > 0 ? shares.reduce((sum, share) => sum + share, 0) : null;
    }

    const parent = uncovered.find((member) => member.name === subject.partOf);

    return parent && !counted.has(subject) && subject.weight === null
      ? getNestedShare(subject, parent)
      : getUncoveredShare(subject);
  });
}

/**
 * The share of a qualifying test that also asks subjects that count: what passing it needs of it
 * alone, since studying those subjects already prepares for the rest of it. Its points over the
 * test's, or an even place among the test's subjects when either is unknown.
 */
function getPlaceInRetest({
  own,
  part,
  structure,
}: {
  own: number | null;
  part: ScoredPart;
  structure: ExamStructure;
}): number | null {
  const max = getPartMaxPoints({ marking: structure.mock?.scoring.marking ?? [], part });

  if (own !== null && max) {
    return own / max;
  }

  const members = structure.subjects.filter((subject) => isInPart({ part: part.name, subject }));

  const places = listCountedSubjects({
    all: structure.subjects,
    choiceGroups: structure.choiceGroups,
    subjects: members,
  });

  return places.length > 0 ? 1 / places.length : null;
}

function retestsCountedSubjects({
  part,
  structure,
}: {
  part: ScoredPart;
  structure: ExamStructure;
}) {
  return structure.subjects.some(
    (subject) =>
      isInPart({ part: part.name, subject }) && !isQualifyingSubject({ structure, subject }),
  );
}

/**
 * Each subject's planning priority: its share of the final score, except that a qualifying test,
 * which can still eliminate the learner, weighs its minimum's share of the points share it would
 * have if it counted, and the shares that count scale to the rest. A qualifying test that also
 * asks subjects that count weighs only its own subjects, by their place in it.
 */
export function listPlanShares(structure: ExamStructure): (number | null)[] {
  const shares = listSubjectShares(structure);
  const counted = new Set(listCountedSubjects(structure));
  const parts = structure.subjects.map((subject) => listQualifyingParts({ structure, subject })[0]);

  const points = structure.subjects.map((subject, index) => {
    const places = listSubjectPlaces({ structure, subject });
    const part = parts[index];

    return part
      ? (places.find(
          (place) => findQualifyingPlace({ part: place.part, structure, subject }) === part,
        )?.points ?? null)
      : sumKnown(
          listScoredSubjectPlaces({ places, structure, subject }).map((place) => place.points),
        );
  });

  const total = structure.subjects.reduce(
    (sum, subject, index) => sum + (counted.has(subject) ? (points[index] ?? 0) : 0),
    0,
  );

  const passing = parts.map((part, index) => {
    const own = points[index] ?? null;

    if (!part) {
      return null;
    }

    if (retestsCountedSubjects({ part, structure })) {
      const place = getPlaceInRetest({ own, part, structure });
      return place === null ? null : getPassShare({ part, structure }) * place;
    }

    return own !== null && total > 0 ? (getPassShare({ part, structure }) * own) / total : null;
  });

  const reserved = structure.subjects.reduce(
    (sum, subject, index) => sum + (counted.has(subject) ? (passing[index] ?? 0) : 0),
    0,
  );

  return shares.map((share, index) => {
    if (parts[index]) {
      return passing[index] ?? null;
    }

    return share === null ? null : share * (1 - reserved);
  });
}
