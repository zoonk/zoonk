import { type WritingEvidence } from "@zoonk/ai/tasks/grading/grade-essay";
import { type z } from "zod";
import { type writingZeroKindSchema } from "../../../library/exams/written-grading";
import { type writtenItemSchema } from "../writing-contract";
import {
  WRITING_CHARACTERS_PER_LINE,
  WRITING_LINE_BREAK,
  estimateWritingLines,
} from "../writing-lines";

type Basis = z.infer<typeof writtenItemSchema>;
type ZeroKind = z.infer<typeof writingZeroKindSchema>;
type Rule = Basis["grading"]["zeroing"][number];

const IDENTITY_PLACEHOLDER =
  /\b(?:advogado|candidate|candidato|exemplo|fulano|name|nome|placeholder)\b/iu;

const IDENTITY =
  /^(?:assinado por|assinatura\s*:|meu nome [ée]|signed by|signature\s*:|my name is)\s+(?<name>\p{L}+(?:\s+\p{L}+)+)[.!]?$/iu;

const TEXT_VERIFIED_ZEROS: ReadonlySet<ZeroKind> = new Set([
  "blank",
  "copiedSupport",
  "identification",
  "tooFewLines",
]);

/**
 * An answer too short to send to the grader still names its author on a line of its own, so the
 * identification rule can be checked without a model.
 */
export function findSignedLine(text: string): string | null {
  const line = text
    .split(WRITING_LINE_BREAK)
    .map((candidate) => candidate.trim())
    .find((candidate) => IDENTITY.test(candidate));

  return line ?? null;
}

export function isTextVerifiedWritingZero(kind: ZeroKind | null | undefined): boolean {
  return kind ? TEXT_VERIFIED_ZEROS.has(kind) : false;
}

function originalText(text: string, quote: string) {
  const start = text.indexOf(quote);

  if (start === -1 || text.includes(quote, start + 1)) {
    return null;
  }

  const before = text.slice(0, start);
  const after = text.slice(start + quote.length);

  if (
    before.split(WRITING_LINE_BREAK).at(-1)?.trim() ||
    after.split(WRITING_LINE_BREAK)[0]?.trim()
  ) {
    return null;
  }

  return `${before}${after}`.trim();
}

function shortEnough(text: string, maxLines: number | null | undefined) {
  return (
    typeof maxLines === "number" &&
    estimateWritingLines({ charactersPerLine: WRITING_CHARACTERS_PER_LINE, text }) <= maxLines
  );
}

function matchesNominatedRule({
  context,
  maxLines,
  onTopicQuote,
  text,
  zeroKind,
  zeroQuote,
}: {
  context: string | null;
  maxLines: Rule["maxLines"];
  onTopicQuote: string | null;
  text: string;
  zeroKind: NonNullable<WritingEvidence["zeroKind"]>;
  zeroQuote: string;
}) {
  switch (zeroKind) {
    case "copiedSupport": {
      const original = context?.includes(zeroQuote) ? originalText(text, zeroQuote) : null;
      return original !== null && shortEnough(original, maxLines);
    }
    case "identification": {
      const name = IDENTITY.exec(zeroQuote)?.groups?.name;

      return Boolean(
        name &&
        !IDENTITY_PLACEHOLDER.test(name) &&
        !context?.includes(name) &&
        text.split(WRITING_LINE_BREAK).some((line) => line.trim() === zeroQuote),
      );
    }
    case "offTopic":
      return !(onTopicQuote?.trim() && text.includes(onTopicQuote));
    case "wrongForm":
      return true;
    default:
      return false;
  }
}

function matchesRule({
  context,
  evidence,
  rule,
  text,
}: {
  context: string | null;
  evidence: WritingEvidence;
  rule: Rule;
  text: string;
}): { kind: ZeroKind; quote: string | null } | null {
  const { kinds, maxLines } = rule;

  if (kinds?.includes("blank") && text.trim() === "") {
    return { kind: "blank", quote: null };
  }

  if (kinds?.includes("tooFewLines") && shortEnough(text, maxLines)) {
    return { kind: "tooFewLines", quote: null };
  }

  const { onTopicQuote, zeroKind, zeroQuote } = evidence;

  if (!zeroKind || !kinds?.includes(zeroKind) || !zeroQuote?.trim() || !text.includes(zeroQuote)) {
    return null;
  }

  const matches = matchesNominatedRule({
    context,
    maxLines,
    onTopicQuote,
    text,
    zeroKind,
    zeroQuote,
  });

  return matches ? { kind: zeroKind, quote: zeroQuote } : null;
}

export function verifiedWritingZero({
  basis,
  context,
  eligible,
  evidence,
}: {
  basis: Basis;
  context: string | null;
  eligible: string;
  evidence: WritingEvidence;
}) {
  const { zeroing } = basis.grading;

  const blankRule =
    eligible.trim() === "" ? zeroing.find(({ kinds }) => kinds?.includes("blank")) : undefined;

  if (blankRule) {
    return { kind: "blank" as const, quote: null, reason: blankRule.text };
  }

  for (const rule of zeroing) {
    const match = matchesRule({ context, evidence, rule, text: eligible });

    if (match) {
      return { ...match, reason: rule.text };
    }
  }

  return null;
}
