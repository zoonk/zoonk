import { type LawCard } from "../requirement-contract";

type Unit = "day" | "hour" | "minute" | "month";

/** One amount a claim says, and how a message names it. */
type Amount = { count: number; unit: Unit };

const MONTHS_PER_YEAR = 12;
const MINUTES_PER_HOUR = 60;
const FIVE_YEARS = 60;

/** Numbers as the laws we read write them, in English, Spanish, Portuguese, French, German, Italian and Polish. */
const SPELLED: Readonly<Record<number, string>> = {
  1: "a an one un una uno um uma une ein eine einen einem einmal raz",
  10: "ten diez dez dix zehn",
  100: "hundred cien cem cent cents hundert",
  1000: "thousand mil mille tausend",
  12: "twelve doce doze douze zwölf",
  14: "fourteen catorce quatorze vierzehn",
  15: "fifteen quince quinze fünfzehn",
  2: "two dos dois duas deux zwei both due",
  20: "twenty veinte vinte vingt zwanzig",
  24: "veinticuatro",
  3: "three tres três trois drei",
  30: "thirty treinta trinta trente dreißig trenta trigésimo",
  4: "four cuatro quatro quatre vier quattro",
  40: "forty cuarenta quarenta quarante vierzig",
  5: "five cinco cinq fünf",
  50: "fifty cincuenta cinquenta cinquante fünfzig",
  500: "quinientos quinhentos",
  5000: "fünftausend",
  50_000: "fünfzigtausend",
  6: "six sixth seis sechs",
  60: "sixty sesenta sessenta soixante sechzig",
  7: "seven siete sete sept sieben",
  8: "eight ocho oito huit acht",
  9: "nine nueve nove neuf neun",
  90: "ninety noventa neunzig",
};

const NUMBER_OF = new Map(
  Object.entries(SPELLED).flatMap(([count, words]) =>
    words.split(" ").map((word) => [word, Number(count)] as const),
  ),
);

const UNITS: readonly (readonly [RegExp, Unit, number])[] = [
  [/^(?:day|días?|dias?|jours?|tage?n?|giorn|dni$)/u, "day", 1],
  [/^(?:hour|horas?|heures?|stunden?|ore$|godzin)/u, "hour", 1],
  [/^(?:minut)/u, "minute", 1],
  [/^(?:month|mes|mês|mois|monat|miesi)/u, "month", 1],
  [
    /^(?:years?|años?|anos?|ans?|années?|jahre?n?|anniversary|ann[io]|lata?|roku?)$/u,
    "month",
    MONTHS_PER_YEAR,
  ],
];

/** One word for how often. */
const OFTEN: readonly (readonly [RegExp, number])[] = [
  [/^(?:annual|yearly|anua(?:l|is)|annuel|jährlich)/u, MONTHS_PER_YEAR],
  [/^(?:biennial|bienal|biennale|bisannuel|zweijährlich)/u, MONTHS_PER_YEAR * 2],
  [/^halbjährlich/u, MONTHS_PER_YEAR / 2],
  [/^(?:triennale|trienal$)/u, MONTHS_PER_YEAR * 3],
  [/^quinquennale/u, FIVE_YEARS],
];

const SIXTH = 6;

/** "Each year", "the sixth anniversary". */
const ORDINAL: readonly (readonly [RegExp, number])[] = [
  [/^(?:first|each|every|cada|chaque|jede[snr]?|per|calendar|another|same)$/u, 1],
  [/^(?:second|other)$/u, 2],
  [/^sixth$/u, SIXTH],
];

const FROM_NUMBER_TO_UNIT = 4;
const TENS = 20;
const HUNDRED = 100;
const MILLION = 1_000_000;

function toWords(quote: string): string[] {
  return quote
    .toLowerCase()
    .replaceAll(/(?<=\d)h\b/gu, " horas")
    .replaceAll(/(?<=\d)[,. ](?=\d{3}\b)/gu, "")
    .replaceAll(/ et (?=un\b)/gu, " ")
    .split(/[^\p{L}\p{N}.]+/u)
    .map((word) => word.replaceAll(/^\.+|\.+$/gu, ""))
    .filter(Boolean);
}

const ORDINAL_ENDING = /^(?<digits>\d+)(?:st|nd|rd|th|\.?[oºª])$/u;

function readNumber(word: string): number | undefined {
  const digits = ORDINAL_ENDING.exec(word)?.groups?.digits;

  if (digits) {
    return Number(digits);
  }

  // Some laws letter what they put in later: "§ 61b".
  const plain = word.replace(/(?<=\d)[a-z]$/u, "");
  return /^\d+(?:\.\d+)?$/u.test(plain) ? Number(plain) : NUMBER_OF.get(word);
}

/** "Twenty-four" is 24 and "one hundred" is 100, beside each of their words. */
function listNumbersAt(words: readonly string[], index: number): number[] {
  const one = readNumber(words[index] ?? "");
  const next = readNumber(words[index + 1] ?? "");

  if (one === undefined) {
    return [];
  }

  if (next === HUNDRED || next === HUNDRED * 10) {
    return [one, one * next];
  }

  return one >= TENS && next !== undefined && next < 10 ? [one, one + next] : [one];
}

function listNumbers(quote: string): Set<number> {
  const words = toWords(quote);
  const found = words.flatMap((_, index) => listNumbersAt(words, index));
  // "10,000,000" is our "10 million".
  return new Set(found.flatMap((count) => (count >= MILLION ? [count, count / MILLION] : [count])));
}

function hasAmount(quote: string, { count, unit }: Amount): boolean {
  const words = toWords(quote);

  return words.some((word, index) => {
    if (unit === "month" && OFTEN.some(([shape, months]) => shape.test(word) && months === count)) {
      return true;
    }

    const found = UNITS.find(([shape]) => shape.test(word));

    if (!found) {
      return false;
    }

    const [, foundUnit, each] = found;
    const start = Math.max(0, index - FROM_NUMBER_TO_UNIT);

    const before = words
      .slice(start, index)
      .flatMap((near, offset) => [
        ...listNumbersAt(words.slice(0, index), start + offset),
        ...ORDINAL.flatMap(([shape, some]) => (shape.test(near) ? [some] : [])),
      ]);

    const isSame = (some: number) =>
      (foundUnit === unit && some * each === count) ||
      (foundUnit === "hour" && unit === "minute" && some * MINUTES_PER_HOUR === count);

    return before.some((some) => isSame(some));
  });
}

type Claim = { from?: readonly { article: string; text: string }[]; kind: string };

function quoteOf(card: LawCard, { from = [] }: Pick<Claim, "from">): string {
  return from
    .map(({ article, text }) => card.texts.find(({ id }) => id === text)?.articles?.[article] ?? "")
    .join(" … ");
}

type Said = { amounts: Amount[]; claim: Claim; name: string };

function ofGroups({ groups }: LawCard): Said[] {
  return groups.flatMap(({ again, first, holds, id, lasts }) => [
    ...[...again, ...holds].flatMap((claim) =>
      claim.kind === "says"
        ? [
            {
              amounts: [claim.months, claim.monthsAtFirst].flatMap((count) =>
                typeof count === "number" ? [{ count, unit: "month" as const }] : [],
              ),
              claim,
              name: `${id} again`,
            },
          ]
        : [],
    ),
    ...first.flatMap((claim) =>
      claim.kind === "says"
        ? [
            {
              amounts: claim.limits.flatMap((limit): Amount[] => {
                if ("days" in limit) {
                  return limit.days > 0 ? [{ count: limit.days, unit: "day" }] : [];
                }

                return "months" in limit
                  ? [{ count: limit.months, unit: "month" }]
                  : [{ count: limit.hoursWorked, unit: "hour" }];
              }),
              claim,
              name: `${id} first`,
            },
          ]
        : [],
    ),
    ...lasts.flatMap((claim) =>
      claim.kind === "says" && typeof claim.minutes === "number"
        ? [
            {
              amounts: [{ count: claim.minutes, unit: "minute" as const }],
              claim,
              name: `${id} lasts`,
            },
          ]
        : [],
    ),
  ]);
}

function ofProof({ proof }: LawCard): Said[] {
  return proof.keepFor.flatMap((claim) =>
    claim.kind === "says"
      ? [
          {
            amounts: [
              ...(claim.years > 0
                ? [{ count: claim.years * MONTHS_PER_YEAR, unit: "month" as const }]
                : []),
              ...(claim.days ? [{ count: claim.days, unit: "day" as const }] : []),
            ],
            claim,
            name: "kept",
          },
        ]
      : [],
  );
}

function canAddUpTo([first, ...rest]: readonly number[], wanted: number): boolean {
  return (
    wanted === 0 ||
    (first !== undefined && (canAddUpTo(rest, wanted - first) || canAddUpTo(rest, wanted)))
  );
}

/** "One hour … Two hours …" is three hours, for the least time several parts take together. */
function isSumOfHours(quote: string, { count, unit }: Amount): boolean {
  const words = toWords(quote);

  const hours = words.flatMap((word, index) =>
    word.startsWith("hour") ? listNumbersAt(words, index - 1).slice(0, 1) : [],
  );

  // A table says the unit once, over its numbers: "Carga horária mínima (horas) … Prática: 2".
  const inTable = quote.includes("(horas)")
    ? [...quote.matchAll(/(?<=: )\d+\b/gu)].map(([digits]) => Number(digits))
    : [];

  const wanted = count / MINUTES_PER_HOUR;
  return unit === "minute" && canAddUpTo([...hours, ...inTable], wanted);
}

/** Every date or length a card says that the words it cites don't have. */
export function listUnquotedAmounts(card: LawCard): string[] {
  return [...ofGroups(card), ...ofProof(card)].flatMap(({ amounts, claim, name }) =>
    amounts
      .filter(
        (amount) => ![hasAmount, isSumOfHours].some((has) => has(quoteOf(card, claim), amount)),
      )
      .map(({ count, unit }) => `${name}: ${count} ${unit}s`),
  );
}

type Line = { claim: Pick<Claim, "from">; words: string };

/** Whom a law is for, and the conditions beside its lines. */
function listConditions(card: LawCard): Line[] {
  const { asks, changes = [], schedules = [], who } = card;
  const groups = card.groups.flatMap(({ from }) => from);

  return [
    ...(who.line ?? []).map(({ words }) => ({
      claim: {
        from: [...who.from, ...groups, ...(card.orderedFor ?? []).flatMap(({ from }) => from)],
      },
      words: words.en,
    })),
    ...[...(who.cities ?? []), ...(who.leavesOut ?? []), ...schedules].map((clause) => ({
      claim: clause,
      words: clause.words.en,
    })),
    ...[...asks, ...changes, ...card.groups.flatMap(({ first, lasts }) => [...first, ...lasts])]
      .filter((clause) => "when" in clause && clause.when !== undefined)
      .map((clause) => ({
        claim: "from" in clause ? clause : {},
        words: "when" in clause ? (clause.when?.en ?? "") : "",
      })),
  ];
}

/** Digits in our own words, such as "up to 4 hours". "Fewer than 50" is at most 49, and "more than 10" is from 11. */
export function listUnquotedDigits(card: LawCard): string[] {
  const lines: Line[] = [
    ...listConditions(card),
    ...card.asks.map((ask) => ({ claim: ask, words: ask.words.en })),
    ...[
      ...card.before,
      ...card.cost,
      ...card.online,
      ...card.proof.keeps,
      ...card.proof.keepFor,
    ].flatMap((claim) => (claim.kind === "says" ? [{ claim, words: claim.words?.en ?? "" }] : [])),
    ...card.groups.flatMap(({ again, first, holds, lasts, starts }) =>
      [...again, ...first, ...holds, ...lasts, ...starts].flatMap((claim) =>
        claim.kind === "says" ? [{ claim, words: claim.words?.en ?? "" }] : [],
      ),
    ),
  ];

  return lines.flatMap(({ claim, words }) => {
    const quoted = listNumbers(
      `${quoteOf(card, claim)} ${(claim.from ?? []).map(({ article }) => article).join(" ")}`,
    );

    const said = [...words.replaceAll(/(?<=\d),(?=\d{3})/gu, "").matchAll(/(?<!NIS)\d+/gu)].map(
      ([digits]) => Number(digits),
    );

    return said
      .filter((count) => ![count - 1, count, count + 1].some((near) => quoted.has(near)))
      .map((count) => `“${words}”: ${count}`);
  });
}
