const FORM = String.raw`(?:discursivas?|dissertativas?|reda[cç][aã]o|pe[cç]as? t[eé]cnicas?|essay)`;

const TEST = String.raw`(?:(?:prova|parte|quest(?:[aã]o|[oõ]es))\s+)?(?:escrita\s+)?${FORM}`;

const WRITTEN_TEST_NAME = new RegExp(
  String.raw`^${TEST}(?:\s*(?:\(|e\s+|/\s*|[-–]\s*)${TEST}\)?)?(?:\s*\(P\d+\))?$`,
  "iu",
);

/**
 * Whether a notice's name is a test answered in writing and nothing else ("Prova discursiva (P3)").
 * A subject can hold the same words and be asked in questions, as "Redação Oficial" is.
 */
export function isWrittenTestName(name: string): boolean {
  return WRITTEN_TEST_NAME.test(name.trim());
}
