import { isDeepStrictEqual } from "node:util";
import { type StepKind } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import {
  MAX_TIP_STEPS,
  grammarTipText,
  tipStepSentence,
} from "../../../library/language/_utils/grammar-tip";
import {
  computesRomanization,
  scriptProblem,
  toStoredRomanization,
} from "../../../library/language/_utils/romanization";
import {
  type GrammarTip,
  grammarTipSchema,
} from "../../../library/steps/contract/grammar-tip-schema";
import { type Json, toJson } from "../_utils/resolved-change";

/** A language whose romanization core converts from the sentence (Serbian) takes that, never the sent one. */
function withStoredRomanization(tip: GrammarTip): GrammarTip {
  if (!computesRomanization(tip.language)) {
    return tip;
  }

  return {
    ...tip,
    steps: tip.steps.map(({ romanization: _sent, ...step }) => {
      const romanization = toStoredRomanization({
        language: tip.language,
        romanization: null,
        text: tipStepSentence(step),
      });

      return romanization ? { ...step, romanization } : step;
    }),
  };
}

function tipProblem({ language, tip }: { language: string; tip: GrammarTip }): string | null {
  const sentences = tip.steps.map(tipStepSentence);
  const mistakes = tip.steps.flatMap(({ mistake }) => (mistake ? [mistake] : []));

  if (tip.language !== language) {
    return `tip.language must be the lesson's language, "${language}".`;
  }

  if (tip.steps.length > MAX_TIP_STEPS) {
    return `A tip has at most ${String(MAX_TIP_STEPS)} steps.`;
  }

  if (sentences.some((sentence) => !sentence.trim())) {
    return "Each tip step needs a non-empty sentence in its parts.";
  }

  if (mistakes.length > 1) {
    return "A tip can have at most one mistake.";
  }

  return scriptProblem({ language, texts: [...sentences, ...mistakes] });
}

/** An explanation's `text` is always written from its tip's steps, so a fix edits the steps, never the text alone. */
export function resolveExplanationTip({
  before,
  content,
  kind,
  language,
}: {
  before?: Json;
  content: Record<string, Json>;
  kind: StepKind;
  language?: string | null;
}): { content: Record<string, Json> } | { problem: string } {
  if (kind !== "explanation" || content.tip === undefined) {
    return { content };
  }

  if (!language) {
    return { problem: "Only a language lesson's explanation has a tip." };
  }

  const parsed = grammarTipSchema.safeParse(content.tip);

  if (!parsed.success) {
    return { content };
  }

  const problem = tipProblem({ language, tip: parsed.data });

  if (problem) {
    return { problem };
  }

  const tip = withStoredRomanization(parsed.data);
  const text = grammarTipText(tip);

  if (
    isJsonObject(before) &&
    isDeepStrictEqual(before.tip, content.tip) &&
    content.text !== undefined &&
    content.text !== before.text &&
    content.text !== text
  ) {
    return { problem: "Edit the tip's steps to change its text." };
  }

  return { content: { ...content, text, tip: toJson(tip) } };
}

/**
 * A grammar tip is read, never answered, and `resolveExplanationTip` decides its shape, so a fix may
 * add, reshape or remove it.
 */
export function withoutTip({ content, kind }: { content: unknown; kind: StepKind }): unknown {
  if (kind !== "explanation" || !isJsonObject(content)) {
    return content;
  }

  const { tip: _tip, ...rest } = content;
  return rest;
}
