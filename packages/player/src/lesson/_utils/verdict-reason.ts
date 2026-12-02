/** The longest reason that still reads as one line of thought under a verdict. */
const REASON_LENGTH = 160;

const BLOCK_START = /^(?:[-*+] |\d+[.)] |#{1,6} |\||```|>|\$\$)/u;

function isBalanced(text: string): boolean {
  return ["$", "`", "**"].every((mark) => (text.split(mark).length - 1) % 2 === 0);
}

function getFirstSentence({ language, text }: { language: string; text: string }): string {
  const [first] = new Intl.Segmenter(language, { granularity: "sentence" }).segment(text);
  return first?.segment.trim() ?? text;
}

/**
 * A verdict's one reason: the feedback when it is one short paragraph, otherwise its first sentence
 * when that stands on its own. `more` says the feedback holds more than the reason, which Explain
 * shows whole.
 */
export function getVerdictReason({
  feedback,
  language,
}: {
  feedback: string | null;
  language: string;
}): { more: boolean; reason: string | null } {
  const text = feedback?.trim() ?? "";

  if (!text) {
    return { more: false, reason: null };
  }

  const [paragraph = ""] = text.split(/\n\s*\n/u);
  const plain = !BLOCK_START.test(paragraph) && !paragraph.includes("\n");

  if (!plain) {
    return { more: true, reason: null };
  }

  if (paragraph === text && text.length <= REASON_LENGTH) {
    return { more: false, reason: text };
  }

  const sentence = getFirstSentence({ language, text: paragraph });

  return sentence.length <= REASON_LENGTH && isBalanced(sentence)
    ? { more: true, reason: sentence }
    : { more: true, reason: null };
}
