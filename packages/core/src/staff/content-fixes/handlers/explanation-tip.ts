import { isDeepStrictEqual } from "node:util";
import { type StepKind } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { grammarTipText, tipStepSentence } from "../../../library/language/_utils/grammar-tip";
import { scriptProblem } from "../../../library/language/_utils/romanization";
import { grammarTipSchema } from "../../../library/steps/contract/teaching-steps";
import { type Json } from "../_utils/resolved-change";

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
  if (kind !== "explanation") {
    return { content };
  }

  const parsed = grammarTipSchema.safeParse(content.tip);

  if (!parsed.success) {
    return { content };
  }

  const tip = parsed.data;
  const sentences = tip.steps.map(tipStepSentence);
  const mistakes = tip.steps.flatMap(({ mistake }) => (mistake ? [mistake] : []));

  if (sentences.some((sentence) => !sentence.trim())) {
    return { problem: "Each tip step needs a non-empty sentence in its parts." };
  }

  if (mistakes.length > 1) {
    return { problem: "A tip can have at most one mistake." };
  }

  const rewritten = grammarTipText(tip);

  if (
    isJsonObject(before) &&
    isDeepStrictEqual(before.tip, content.tip) &&
    content.text !== undefined &&
    content.text !== before.text &&
    content.text !== rewritten
  ) {
    return { problem: "Edit the tip's steps to change its text." };
  }

  const problem = scriptProblem({
    language: language ?? tip.language,
    texts: [...sentences, ...mistakes],
  });

  return problem ? { problem } : { content: { ...content, text: rewritten } };
}
