const EMAIL_LOCAL_PART = String.raw`[\da-z]+(?:(?:[._+-]|\s+(?:dot|period|plus|underscore|hyphen)\s+)[\da-z]+)*`;
const EMAIL_DOMAIN_LABEL = String.raw`[\da-z]+(?:(?:-|\s+hyphen\s+)[\da-z]+)*`;

function englishEmailPattern(dot: string): RegExp {
  const continuation = String.raw`(?:${dot}|\s+(?:dot|period)\s+)${EMAIL_DOMAIN_LABEL}`;
  const domain = String.raw`${EMAIL_DOMAIN_LABEL}(?:${continuation})+`;

  return new RegExp(
    String.raw`(?<![\w.'’+@-])(?<address>${EMAIL_LOCAL_PART}(?:[ \t]*@[ \t]*|\s+at\s+)${domain})(?![\w+@-]|${continuation})`,
    "giu",
  );
}

const ENGLISH_EMAIL_ADDRESS = englishEmailPattern(String.raw`\.`);
const ENGLISH_EMAIL_WITH_SPACES = englishEmailPattern(String.raw`\.[ \t]*`);

const EMAIL_SYMBOLS: Readonly<Record<string, string>> = {
  at: "@",
  dot: ".",
  hyphen: "-",
  period: ".",
  plus: "+",
  underscore: "_",
};

function emailToken(address: string): string {
  return address
    .toLowerCase()
    .replaceAll(/[ \t]*@[ \t]*/gu, "@")
    .replaceAll(/\.\s+/gu, ".")
    .replaceAll(
      /\s+(?<symbol>at|dot|hyphen|period|plus|underscore)\s+/gu,
      (separator, word: string) => EMAIL_SYMBOLS[word] ?? separator,
    );
}

type EmailReference = { address: string; nextWord: string };

function emailEnd({
  candidate,
  following,
  references,
  toTokens,
}: {
  candidate: string;
  following: string;
  references: readonly EmailReference[];
  toTokens: (text: string) => string[];
}): number {
  const spacedDots = Array.from(candidate.matchAll(/\.[ \t]+/gu), (match) => match.index);

  if (spacedDots.length === 0) {
    return candidate.length;
  }

  const ends = [...spacedDots, candidate.length];

  const matchingEnd = ends.findLast((end) => {
    const address = emailToken(candidate.slice(0, end));
    const nextWord = toTokens(candidate.slice(end) + following)[0];

    return references.some(
      (reference) =>
        reference.address === address &&
        (end === candidate.length || reference.nextWord === nextWord),
    );
  });

  if (matchingEnd !== undefined) {
    return matchingEnd;
  }

  const punctuation = spacedDots.find(
    (end) => candidate.slice(0, end).search(ENGLISH_EMAIL_ADDRESS) === 0,
  );

  const prefix = punctuation === undefined ? candidate : candidate.slice(0, punctuation);

  return references.some((reference) => reference.address === emailToken(prefix))
    ? candidate.length
    : prefix.length;
}

export function getSpokenEmailSpans({
  reference,
  text,
  toTokens,
}: {
  reference?: string;
  text: string;
  toTokens: (text: string) => string[];
}) {
  const references = Array.from((reference ?? "").matchAll(ENGLISH_EMAIL_ADDRESS), (match) => {
    const [address] = match;
    const following = reference?.slice(match.index + address.length) ?? "";

    return { address: emailToken(address), nextWord: toTokens(following)[0] ?? "" };
  });

  return Array.from(text.matchAll(ENGLISH_EMAIL_WITH_SPACES), (match) => {
    const [candidate] = match;
    const start = match.index;
    const following = text.slice(start + candidate.length);
    const length = emailEnd({ candidate, following, references, toTokens });
    const address = candidate.slice(0, length);

    return { address, end: start + length, start, token: emailToken(address) };
  });
}
