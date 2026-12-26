import { useExtracted } from "next-intl";
import { type MathWords } from "./math-words";
import { speakRichBlocks, speakRichInline } from "./rich-text-speech";

function useNotationWords() {
  const t = useExtracted();

  return {
    above: ({ base, value }) =>
      t({
        description: "Screen reader words for a label above a symbol in a formula.",
        message: "{value} above {base}",
        values: { base, value },
      }),
    actuarial: (value) =>
      t({
        description: "Screen reader words for an actuarial angle in a formula.",
        message: "{value} with a top and right rule",
        values: { value },
      }),
    arrow: t({
      description: "Screen reader words for a right-pointing arrow in a formula.",
      message: "right arrow",
    }),
    because: t({
      description: "Screen reader words for a reason in a formula.",
      message: "because",
    }),
    below: ({ base, value }) =>
      t({
        description: "Screen reader words for a label below a symbol in a formula.",
        message: "{value} below {base}",
        values: { base, value },
      }),
    both: t({
      description: "Screen reader words for logical conjunction in a formula.",
      message: "and",
    }),
    boxed: (value) =>
      t({
        description: "Screen reader words for a boxed result in a formula.",
        message: "{value} in a box",
        values: { value },
      }),
    cancelled: (value) =>
      t({
        description:
          "Screen reader words for a canceled factor or crossed out expression in a formula.",
        message: "{value} crossed out",
        values: { value },
      }),
    ceiling: t({
      description: "Screen reader words for the opening ceiling bracket, rounding up in a formula.",
      message: "ceiling of",
    }),
    choose: ({ base, value }) =>
      t({
        description: "Screen reader words for a binomial coefficient in a formula.",
        message: "{value} choose {base}",
        values: { base, value },
      }),
    composed: t({
      description:
        'Screen reader words for the ring ∘ between two functions in a formula, said in its place between their names, as a math teacher reads the symbol aloud: "f composed with g".',
      message: "composed with",
    }),
    either: t({
      description: "Screen reader words for logical disjunction in a formula.",
      message: "or",
    }),
    floor: t({
      description: "Screen reader words for the opening floor bracket, rounding down in a formula.",
      message: "floor of",
    }),
    fromTo: ({ lower, upper }) =>
      t({
        description:
          '[math] Screen reader words for the limits of a sum or an integral in a formula, said after its symbol: "∫ from 0 to 2".',
        message: "from {lower} to {upper}",
        values: { lower, upper },
      }),
    modulo: t({
      description: "Screen reader words for a remainder operation in a formula.",
      message: "modulo",
    }),
    over: (lower) =>
      t({
        description:
          'Screen reader words for what a sum or an integral covers when it has no upper limit, said after its symbol: "∑ over i".',
        message: "over {lower}",
        values: { lower },
      }),
    overbrace: (value) =>
      t({
        description: "Screen reader words for a brace above a group in a formula.",
        message: "brace above {value}",
        values: { value },
      }),
    therefore: t({
      description: "Screen reader words for a conclusion in a formula.",
      message: "therefore",
    }),
    underbrace: (value) =>
      t({
        description: "Screen reader words for a brace below a group in a formula.",
        message: "brace below {value}",
        values: { value },
      }),
    underlined: (value) =>
      t({
        description: "Screen reader words for an underlined digit or expression in a formula.",
        message: "{value} underlined",
        values: { value },
      }),
    unknown: t({
      description: "Screen reader words for an unsupported math command in a formula.",
      message: "unknown symbol",
    }),
    upTo: (upper) =>
      t({
        description:
          'Screen reader words for the upper limit of a sum or an integral that has no lower one, said after its symbol: "∑ up to n".',
        message: "up to {upper}",
        values: { upper },
      }),
    xor: t({
      description: "Screen reader words for exclusive disjunction in a formula.",
      message: "exclusive or",
    }),
  } satisfies Partial<MathWords>;
}

export function useMathWords(): MathWords {
  const t = useExtracted();
  const notation = useNotationWords();

  return {
    ...notation,
    bar: (base) =>
      t({
        description:
          'Screen reader words for a letter with a bar over it, such as a mean: "x bar".',
        message: "{base} bar",
        values: { base },
      }),
    cubeRoot: (radicand) =>
      t({
        description: 'Screen reader words for a cube root: "cube root of 8".',
        message: "cube root of {radicand}",
        values: { radicand },
      }),
    cubed: t({
      description: 'Screen reader words for a formula, said after its base: "x cubed".',
      message: "cubed",
    }),
    dot: (base) =>
      t({
        description:
          'Screen reader words for a letter with a dot over it, a rate of change in physics: "x dot".',
        message: "{base} dot",
        values: { base },
      }),
    fraction: (fractionParts) =>
      t({
        description: 'Screen reader words for a fraction: "1 over 4".',
        message: "{numerator} over {denominator}",
        values: fractionParts,
      }),
    hat: (base) =>
      t({
        description:
          'Screen reader words for a letter with a hat over it, such as an estimate: "p hat".',
        message: "{base} hat",
        values: { base },
      }),
    nthRoot: (rootParts) =>
      t({
        description:
          'Screen reader words for a root with an index other than 2 or 3; {index} is a number such as 4 or a letter such as n: "4th root of 16", "nth root of x".',
        message: "{index}th root of {radicand}",
        values: rootParts,
      }),
    power: (exponent) =>
      t({
        description:
          'Screen reader words for an exponent, said after its base: "2 to the power of 10".',
        message: "to the power of {exponent}",
        values: { exponent },
      }),
    root: (radicand) =>
      t({
        description: 'Screen reader words for a square root: "square root of 2".',
        message: "square root of {radicand}",
        values: { radicand },
      }),
    squared: t({
      description: 'Screen reader words for a formula, said after its base: "x squared".',
      message: "squared",
    }),
    subscript: (index) =>
      t({
        description: 'Screen reader words for an index, said after its base: "x sub 1".',
        message: "sub {index}",
        values: { index },
      }),
    tilde: (base) =>
      t({
        description: 'Screen reader words for a letter with a tilde over it: "x tilde".',
        message: "{base} tilde",
        values: { base },
      }),
    vector: (base) =>
      t({
        description:
          'Screen reader words for a letter with an arrow over it, a vector: "vector v".',
        message: "vector {base}",
        values: { base },
      }),
  };
}

/**
 * Lesson rich text as a screen reader should hear it, for an `aria-label`, an announcement or any
 * other string: "Matched 1 over 2 with 0.5.", never "Matched $\frac{1}{2}$ with 0.5.". Read it the
 * way the screen draws it: `inline` for text drawn with `LessonRichText`, `blocks` for
 * `RichTextBlocks`.
 */
export function useSpokenText(): {
  blocks: (text: string) => string;
  inline: (text: string) => string;
} {
  const words = useMathWords();

  return {
    blocks: (text) => speakRichBlocks({ text, words }),
    inline: (text) => speakRichInline({ text, words }),
  };
}
