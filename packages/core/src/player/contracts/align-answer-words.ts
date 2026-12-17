export type AnswerWords = { placed: string[]; expected: string[] };
type Part = { kind: "right" | "same" | "wrong"; text: string };

/** The verdict and the tiles keep the same longest match. A tie favors the earlier expected word. */
export function alignAnswerWords({
  placed,
  expected,
  normalize,
}: AnswerWords & { normalize: (word: string) => string }): Part[] {
  const words = placed.map((word) => normalize(word));
  const answer = expected.map((word) => normalize(word));
  const width = answer.length + 1;
  const lengths = new Uint32Array((words.length + 1) * width);

  for (let i = words.length - 1; i >= 0; i -= 1) {
    for (let j = answer.length - 1; j >= 0; j -= 1) {
      const cell = i * width + j;

      lengths[cell] =
        words[i] === answer[j]
          ? 1 + (lengths[cell + width + 1] ?? 0)
          : Math.max(lengths[cell + width] ?? 0, lengths[cell + 1] ?? 0);
    }
  }

  const parts: Part[] = [];
  let i = 0;
  let j = 0;

  while (i < words.length || j < answer.length) {
    const cell = i * width + j;
    const given = placed[i];
    const right = expected[j];

    if (given !== undefined && right !== undefined && words[i] === answer[j]) {
      parts.push({ kind: "same", text: right });
      i += 1;
      j += 1;
    } else if (
      given !== undefined &&
      (right === undefined || lengths[cell] === lengths[cell + width])
    ) {
      parts.push({ kind: "wrong", text: given });
      i += 1;
    } else if (right !== undefined) {
      parts.push({ kind: "right", text: right });
      j += 1;
    }
  }

  return parts;
}
