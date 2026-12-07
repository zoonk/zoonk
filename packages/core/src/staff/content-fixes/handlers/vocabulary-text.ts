import {
  computedRomanizationRule,
  computesRomanization,
  romanizationProblem,
  scriptProblem,
  toStoredRomanization,
} from "../../../library/language/_utils/romanization";

/**
 * The romanization a set stores: the one sent, or for a language whose romanization is its text
 * converted (Serbian), that conversion, which a different one sent can't replace.
 */
function storedRomanization({
  language,
  sent,
  text,
}: {
  language: string;
  sent: string | null | undefined;
  text: string;
}): { problem: string } | { romanization: string | null | undefined } {
  if (!computesRomanization(language)) {
    return { romanization: sent };
  }

  const converted = toStoredRomanization({ language, romanization: null, text });

  if (sent === undefined || sent === converted) {
    return { romanization: converted };
  }

  return { problem: computedRomanizationRule(converted) };
}

/** The romanization a Word or Sentence set stores, or the rule its new text or romanization breaks. */
export function checkVocabularyText({
  language,
  row,
  sentRomanization,
  text,
}: {
  language: string;
  row: { romanization: string | null; text: string };
  sentRomanization: string | null | undefined;
  text: string | undefined;
}): { problem: string } | { romanization: string | null | undefined } {
  const script = text === undefined ? null : scriptProblem({ language, texts: [text] });

  if (script) {
    return { problem: script };
  }

  const stored = storedRomanization({ language, sent: sentRomanization, text: text ?? row.text });

  if ("problem" in stored) {
    return stored;
  }

  const problem = romanizationProblem({
    current: row.romanization,
    sent: stored.romanization,
    text: text ?? row.text,
  });

  return problem ? { problem } : stored;
}
