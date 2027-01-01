import { type FontFile, LAST_CODE_POINT, type LookFace } from "./look-contract";

const RULE = "@font-face";
/** A stranger's stylesheet can open thousands and close none. */
const MOST_RULES = 400;
const LONGEST_RULE = 8000;

const SOURCE = /url\((?<url>[^()]*)\)/giu;
const LETTERS = /U\+(?<from>[\da-f?]+)(?:-(?<to>[\da-f]+))?/giu;
const HEX = 16;

const REGULAR = 400;
const BOLD = 700;
const HEAVIEST = 1000;

/** A lowercase a, which any typeface for the letters of this page has. */
const LATIN = 97;

export type FontFace = {
  family: string;
  isSlanted: boolean;
  letters: FontFile["letters"];
  /** The same file in the formats its site offers, the best first. */
  urls: string[];
  weights: FontFile["weights"];
};

const bare = (name: string) =>
  name
    .trim()
    .replaceAll(/^["']|["']$/gu, "")
    .trim();

function readDescriptor(body: string, name: string): string | null {
  return new RegExp(`(?:^|[;\\s])${name}\\s*:\\s*([^;]+)`, "iu").exec(body)?.[1]?.trim() ?? null;
}

function readWeights(value: string | null): FontFile["weights"] {
  const [from = REGULAR, to = from] = (value ?? "")
    .replace("normal", String(REGULAR))
    .replace("bold", String(BOLD))
    .split(/\s+/u)
    .map((weight) => Math.round(Number(weight)))
    .filter((weight) => weight > 0 && weight <= HEAVIEST);

  return { from, to };
}

function readLetters(value: string | null): FontFile["letters"] {
  const ranges = [...(value ?? "").matchAll(LETTERS)].flatMap(({ groups }): [number, number][] => {
    const first = groups?.from ?? "";
    const from = Number.parseInt(first.replaceAll("?", "0"), HEX);
    const to = Number.parseInt((groups?.to ?? first).replaceAll("?", "f"), HEX);
    return from <= Math.min(to, LAST_CODE_POINT) ? [[from, Math.min(to, LAST_CODE_POINT)]] : [];
  });

  return ranges.length > 0 ? ranges : null;
}

function toAddress(url: string, base: string): string[] {
  return URL.canParse(url, base) ? [new URL(url, base).href] : [];
}

const isPacked = (url: string) => /woff2/iu.test(url);

function listRules(css: string): string[] {
  return css
    .split(RULE, MOST_RULES + 1)
    .slice(1)
    .map((rest) => rest.slice(0, LONGEST_RULE))
    .filter((rest) => rest.includes("}"))
    .map((rest) => rest.slice(rest.indexOf("{") + 1, rest.indexOf("}")));
}

/** The typefaces a site's stylesheet, or its page, brings with it. */
export function readFontFaces(css: string, base: string): FontFace[] {
  return listRules(css).flatMap((body) => {
    const family = readDescriptor(body, "font-family");

    const urls = [...body.matchAll(SOURCE)]
      .flatMap(({ groups: source }) => toAddress(bare(source?.url ?? ""), base))
      .filter((url) => url.startsWith("https:") && !/\.(?:eot|svg)\b/iu.test(url))
      .toSorted((one, other) => Number(isPacked(other)) - Number(isPacked(one)));

    return family && urls.length > 0
      ? [
          {
            family: bare(family),
            isSlanted: /italic|oblique/iu.test(readDescriptor(body, "font-style") ?? ""),
            letters: readLetters(readDescriptor(body, "unicode-range")),
            urls,
            weights: readWeights(readDescriptor(body, "font-weight")),
          },
        ]
      : [];
  });
}

/** What a device that lacks the others would show, by the names stylesheets end with. */
const DEVICE_FACES: [RegExp, LookFace["kind"]][] = [
  [/^(?:monospace|ui-monospace|menlo|consolas|courier.*|sfmono.*|monaco)$/iu, "mono"],
  [/^(?:serif|ui-serif|times.*|georgia|cambria|garamond|palatino.*|baskerville)$/iu, "serif"],
  [
    /^(?:sans-serif|system-ui|ui-sans-serif|ui-rounded|-apple-system|blinkmacsystemfont|arial|helvetica.*|segoe ui|verdana|tahoma|roboto|sf pro.*)$/iu,
    "sans",
  ],
];

const toKind = (family: string) => DEVICE_FACES.find(([names]) => names.test(family))?.[1] ?? null;

const farFrom = (weight: number, { from, to }: FontFile["weights"]) =>
  Math.max(from - weight, weight - to, 0);

const has = (letters: FontFile["letters"], letter: number) =>
  !letters || letters.some(([from, to]) => from <= letter && letter <= to);

/** The files a typeface writes one weight with: the ones the page asked for, or else the Latin one. */
function pickWeight({
  asked,
  faces,
  weight,
}: {
  asked: ReadonlySet<string>;
  faces: readonly FontFace[];
  weight: number;
}): FontFace[] {
  const nearest = Math.min(...faces.map(({ weights }) => farFrom(weight, weights)));
  const own = faces.filter(({ weights }) => farFrom(weight, weights) === nearest);
  const used = own.filter(({ urls }) => urls.some((url) => asked.has(url)));
  return used.length > 0 ? used : own.filter(({ letters }) => has(letters, LATIN));
}

export type PickedFace = { faces: FontFace[]; family: string | null; kind: LookFace["kind"] };

/** The typeface a style asks for: the first its site brings, or the kind a device shows instead. */
export function pickTypeface({
  asked,
  faces,
  stack,
  weights,
}: {
  asked: ReadonlySet<string>;
  faces: readonly FontFace[];
  stack: string;
  weights: readonly number[];
}): PickedFace {
  const families = stack.split(",").map((family) => bare(family));
  const kind = families.map((family) => toKind(family)).find((found) => found !== null) ?? "sans";

  for (const family of families) {
    const own = faces.filter((face) => face.family === family && !face.isSlanted);

    if (own.length > 0) {
      const picked = weights.flatMap((weight) => pickWeight({ asked, faces: own, weight }));
      return { faces: [...new Set(picked)], family, kind };
    }

    if (toKind(family)) {
      break;
    }
  }

  return { faces: [], family: null, kind };
}

/** Next.js writes `__DM_Sans_b91aa7` for DM Sans. */
export function toTypefaceName(family: string): string {
  const own = /^__(?<name>.+)_[\da-f]{6}$/iu.exec(family)?.groups?.name;
  return (own ?? family).replaceAll("_", " ").trim();
}
