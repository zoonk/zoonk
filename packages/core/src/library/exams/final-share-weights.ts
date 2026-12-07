import { getSubjectShareFallback } from "../../exams/_utils/subject-share-fallback";
import { type ExamStructure } from "./blueprint-contract";
import { type SubjectPlace } from "./subject-places";

type Subject = ExamStructure["subjects"][number];

type TermMember = { places: SubjectPlace[]; subject: Subject };

export type ShareTerm = { counted: TermMember[]; members: TermMember[]; share: number };

type ProposedWeight = {
  kind: "balance" | "fixed" | "single";
  share: number;
  subject: Subject;
  term: ShareTerm;
};

const SHARE_TOLERANCE = 0.01;

function sumPoints(places: readonly SubjectPlace[], fallback: number): number {
  return places.reduce<number>((sum, place) => sum + (place.points ?? fallback), 0);
}

function getPointBasis(members: readonly TermMember[]) {
  const places = members.flatMap((member) => member.places);
  const fallback = getSubjectShareFallback(places.map((place) => place.points));
  return { fallback, total: sumPoints(places, fallback) };
}

/** Only the notice's own numbers fix a subject's part of a term; an even split must yield to a stated weight. */
function fixesContributions(term: ShareTerm): boolean {
  return (
    term.counted.length === 1 ||
    term.counted.every((member) => member.places.every((place) => place.stated))
  );
}

function getFixedShare({ subject, term }: { subject: Subject; term: ShareTerm }): number {
  const member = term.members.find((entry) => entry.subject === subject);
  const { fallback, total } = getPointBasis(term.counted);

  return member && total > 0 ? (term.share * sumPoints(member.places, fallback)) / total : 0;
}

function proposeWeight({
  subject,
  terms,
}: {
  subject: Subject;
  terms: ShareTerm[];
}): ProposedWeight[] {
  const weight = subject.weight;

  if (weight === null || terms.length === 0) {
    return [];
  }

  if (terms.length === 1) {
    return terms.map((term) => ({ kind: "single", share: weight, subject, term }));
  }

  const fixed = terms.filter((term) => fixesContributions(term));
  const open = terms.filter((term) => !fixed.includes(term));
  const balance = weight - fixed.reduce((sum, term) => sum + getFixedShare({ subject, term }), 0);
  const pool = open.reduce((sum, term) => sum + term.share, 0);

  if (balance < -SHARE_TOLERANCE || balance > pool + SHARE_TOLERANCE) {
    return [];
  }

  return [
    ...fixed.map<ProposedWeight>((term) => ({
      kind: "fixed",
      share: getFixedShare({ subject, term }),
      subject,
      term,
    })),
    ...open.map<ProposedWeight>((term) => ({
      kind: "balance",
      share: (Math.max(0, balance) * term.share) / pool,
      subject,
      term,
    })),
  ];
}

function getRemainder({
  term,
  weights,
}: {
  term: ShareTerm;
  weights: ReadonlyMap<Subject, number>;
}): number {
  return (
    term.share - term.counted.reduce((sum, { subject }) => sum + (weights.get(subject) ?? 0), 0)
  );
}

function fitsTerm({
  term,
  weights,
}: {
  term: ShareTerm;
  weights: ReadonlyMap<Subject, number>;
}): boolean {
  const remainder = getRemainder({ term, weights });
  const hasRoom = term.counted.some(({ subject }) => !weights.has(subject));

  return remainder >= -SHARE_TOLERANCE && (hasRoom || remainder <= SHARE_TOLERANCE);
}

export function listTermWeights({
  subjects,
  terms,
}: {
  subjects: readonly Subject[];
  terms: ShareTerm[];
}): Map<ShareTerm, Map<Subject, number>> {
  const proposed = subjects.flatMap((subject) =>
    proposeWeight({
      subject,
      terms: terms.filter((term) => term.members.some((member) => member.subject === subject)),
    }),
  );

  const invalid = new Set(
    terms.flatMap((term) => {
      const entries = proposed.filter((entry) => entry.term === term);
      const weights = new Map(entries.map((entry) => [entry.subject, entry.share]));

      return fitsTerm({ term, weights })
        ? []
        : entries.filter((entry) => entry.kind === "balance").map((entry) => entry.subject);
    }),
  );

  return new Map(
    terms.map((term) => {
      const entries = proposed.filter(
        (entry) => entry.term === term && !invalid.has(entry.subject),
      );

      const weights = new Map(entries.map((entry) => [entry.subject, entry.share]));
      const fixed = entries.filter((entry) => entry.kind === "fixed");

      return [
        term,
        fitsTerm({ term, weights })
          ? weights
          : new Map(fixed.map((entry) => [entry.subject, entry.share])),
      ];
    }),
  );
}

export function splitTerm({
  term,
  weights,
}: {
  term: ShareTerm;
  weights: ReadonlyMap<Subject, number>;
}): Map<Subject, number | null> {
  const byPoints = term.counted.filter(({ subject }) => !weights.has(subject));
  const remainder = Math.max(0, getRemainder({ term, weights }));
  const { fallback, total } = getPointBasis(byPoints);

  return new Map(
    term.members.map(({ places, subject }) => [
      subject,
      weights.get(subject) ??
        (total > 0 ? (remainder * sumPoints(places, fallback)) / total : null),
    ]),
  );
}
