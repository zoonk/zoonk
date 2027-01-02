const TOKEN =
  /\((?:[^()\\]|\\[\s\S])*\)|<<|>>|<[\da-fA-F\s]*>|[[\]]|\/[^\s()<>[\]{}/%]*|[^\s()<>[\]{}/%]+/gu;

const OPERATOR = /^[A-Za-z'"][\w*]*$/u;
const CONSTANTS = new Set(["false", "null", "true"]);

export type PdfOperation = { end: number; name: string; operands: string[]; start: number };

/** A page's drawing commands, each with the operands written before it. */
export function* readOperations(content: string): Generator<PdfOperation> {
  const waiting: { index: number; token: string }[] = [];

  for (const { 0: token, index } of content.matchAll(TOKEN)) {
    if (OPERATOR.test(token) && !CONSTANTS.has(token)) {
      yield {
        end: index + token.length,
        name: token,
        operands: waiting.map((operand) => operand.token),
        start: waiting[0]?.index ?? index,
      };

      waiting.length = 0;
    } else {
      waiting.push({ index, token });
    }
  }
}
