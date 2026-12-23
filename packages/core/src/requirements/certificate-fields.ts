import { type RequirementFacts, holdsFor } from "./applies-to";
import { type LawCard, type ProofField } from "./requirement-contract";

/** What a certificate prints under the name, in this order. The rest of a record isn't on it. */
const PRINTED = [
  "date",
  "hours",
  "place",
  "instructors",
  "instructorQualifications",
  "jobTitle",
  "primaryLanguage",
  "testResult",
] as const satisfies readonly ProofField[];

export type PrintedField = (typeof PRINTED)[number];

/** Whoever asks a company for a proof looks for these first, so they're there even when no law names them. */
const ALWAYS: ReadonlySet<ProofField> = new Set(["date", "primaryLanguage"]);

function listProofFields({ proof }: LawCard, facts: RequirementFacts): ReadonlySet<ProofField> {
  return new Set(
    proof.shows
      .filter((clause) => !clause.for || holdsFor(clause.for, facts))
      .flatMap(({ fields }) => fields),
  );
}

/** The fields a certificate has, by what its law wants shown. Null: a course no law asks for. */
export function getCertificateFields(
  card: LawCard | null,
  facts: RequirementFacts,
): PrintedField[] {
  const wanted = card ? listProofFields(card, facts) : new Set<ProofField>();
  return PRINTED.filter((field) => ALWAYS.has(field) || wanted.has(field));
}

/**
 * Whether it's signed on paper, by the person and by whoever answers for the training. Brazil's NR-1 wants both
 * signatures on the certificate (1.7.1.1), and one on a screen counts only with an ICP-Brasil certificate
 * (1.6.2). So we print the sheet, and the record keeps the photo of the signed one (1.6.3).
 */
export function isSignedOnPaper(card: LawCard | null, facts: RequirementFacts): boolean {
  return card !== null && listProofFields(card, facts).has("technicalLeadSignature");
}
