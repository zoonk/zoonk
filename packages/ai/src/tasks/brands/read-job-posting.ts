import "server-only";
import { LANGUAGE_CODE_PATTERN, getBaseLanguage } from "@zoonk/utils/languages";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { runObjectTask } from "../_utils/run-object-task";
import { listPostingPieces, readPieces, toNumberedPage } from "./posting-lines";
import systemPrompt from "./read-job-posting.prompt.md";

/**
 * On 4 jobs and 4 pages that aren't one, in 3 languages (22 Dec 2026), Luna, Haiku 5.5 and Flash
 * Lite told them all apart. Luna's lines were the shortest and cost the least, and nobody waits.
 */
const defaultModel = "openai/gpt-6-luna";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;

const SECTIONS = ["about", "does", "asks", "plus", "offers", "steps", "company"] as const;
const EMPLOYMENTS = ["fullTime", "partTime", "contract", "internship", "temporary"] as const;
const PAY_PERIODS = ["hour", "month", "year"] as const;
const WORK_MODES = ["onSite", "hybrid", "remote"] as const;

/* oxlint-disable sort-keys -- Models write fields in this order, and each builds on the ones before. */
const schema = z.object({
  isOpen: z.boolean(),
  title: z.string(),
  place: z.string(),
  language: z.string(),
  lines: z.array(z.object({ number: z.int(), is: z.enum([...SECTIONS, "person", "site"]) })),
  employment: z.enum(EMPLOYMENTS).nullable(),
  workMode: z.enum(WORK_MODES).nullable(),
  pay: z.string(),
  payMin: z.number().nullable(),
  payMax: z.number().nullable(),
  payCurrency: z.string().nullable(),
  payPeriod: z.enum(PAY_PERIODS).nullable(),
  postedOn: z.string().nullable(),
  closesOn: z.string().nullable(),
  products: z.array(z.int()),
  applicantsKnow: z.string(),
});
/* oxlint-enable sort-keys */

type Raw = z.infer<typeof schema>;

type JobPostingFacts = {
  closesOn: string | null;
  employment: (typeof EMPLOYMENTS)[number] | null;
  /** As the page words it. */
  pay: string | null;
  payCurrency: string | null;
  payMax: number | null;
  payMin: number | null;
  payPeriod: (typeof PAY_PERIODS)[number] | null;
  postedOn: string | null;
  workMode: (typeof WORK_MODES)[number] | null;
};

export type ReadJobPosting = {
  /** In English, what the job expects of whoever applies, or null when anyone could start. */
  applicantsKnow: string | null;
  facts: JobPostingFacts;
  /** One job people can still apply to. */
  isOpen: boolean;
  /** The one it's written in, or null when it isn't a job. */
  language: string | null;
  /** The page's own words, line by line, in its order. */
  lines: { section: (typeof SECTIONS)[number]; text: string }[];
  /** As the page writes it, or null when it doesn't say. */
  place: string | null;
  /** Which of `products` it works on. */
  products: string[];
  title: string | null;
};

export type ReadJobPostingParams = {
  /** The page's own text, a stranger's words, with a line of its own for each of its lines. */
  page: string;
  /** Names of what the company makes. */
  products: readonly string[];
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

const ADDRESS = /https?:|www\.|@/iu;
/** Someone's email or phone number is for the company's own page. */
const CONTACT = /\S@\S+\.\S|\+\d[\d\s()/-]{7,}/u;

function squash(text: string): string {
  return text.replaceAll(/\s+/gu, " ").toLowerCase();
}

/** Only words the page shows stand for the job itself, so nothing written about it can name it. */
function copyFrom(page: string, words: string): string | null {
  const line = words.replaceAll(/\s+/gu, " ").trim();
  return line && squash(page).includes(squash(line)) ? line : null;
}

function listNumbers(text: string): string[] {
  return (text.match(/\d(?:[\d.,'’\s]*\d)?/gu) ?? []).map((number) =>
    number.replaceAll(/\D/gu, ""),
  );
}

/** An amount is right when its digits are the page's: 52000 for "52.000 €", "52,000.00" or "52k". */
function isAmountIn({ amount, words }: { amount: number; words: string }): boolean {
  const written = listNumbers(words);

  return [
    String(amount).replaceAll(/\D/gu, ""),
    amount.toFixed(2).replaceAll(/\D/gu, ""),
    ...(/\dk\b/iu.test(words) ? [String(amount / 1000).replaceAll(/\D/gu, "")] : []),
  ].some((digits) => written.includes(digits));
}

function readPay({ page, raw }: { page: string; raw: Raw }) {
  const pay = copyFrom(page, raw.pay);
  const { payCurrency, payMax, payMin, payPeriod } = raw;

  const isStated =
    pay !== null &&
    payMin !== null &&
    payMax !== null &&
    payMin > 0 &&
    payMin <= payMax &&
    /^[A-Z]{3}$/u.test(payCurrency ?? "") &&
    [payMin, payMax].every((amount) => isAmountIn({ amount, words: pay }));

  return isStated
    ? { pay, payCurrency, payMax, payMin, payPeriod }
    : { pay, payCurrency: null, payMax: null, payMin: null, payPeriod: null };
}

/** A date worked out from "in two weeks" or a day with no year could close a job that's still open. */
function readDay({ day, page }: { day: string | null; page: string }): string | null {
  const { date, year } = /^(?<year>\d{4})-\d{2}-(?<date>\d{2})$/u.exec(day ?? "")?.groups ?? {};

  if (!day || !date || !year || Number.isNaN(Date.parse(day))) {
    return null;
  }

  const written: ReadonlySet<string> = new Set(page.match(/\d+/gu));
  const says = (...forms: string[]) => forms.some((form) => written.has(form));
  return says(year, year.slice(2)) && says(date, String(Number(date))) ? day : null;
}

function readFacts({ page, raw }: { page: string; raw: Raw }): JobPostingFacts {
  return {
    ...readPay({ page, raw }),
    closesOn: readDay({ day: raw.closesOn, page }),
    employment: raw.employment,
    postedOn: readDay({ day: raw.postedOn, page }),
    workMode: raw.workMode,
  };
}

const NO_JOB: ReadJobPosting = {
  applicantsKnow: null,
  facts: {
    closesOn: null,
    employment: null,
    pay: null,
    payCurrency: null,
    payMax: null,
    payMin: null,
    payPeriod: null,
    postedOn: null,
    workMode: null,
  },
  isOpen: false,
  language: null,
  lines: [],
  place: null,
  products: [],
  title: null,
};

function readLines({ page, raw, title }: { page: string; raw: Raw; title: string }) {
  const pieces = listPostingPieces(page);
  const names = new Set([squash(title), squash(raw.place)]);
  // The first word on a line stands, so no line shows twice.
  const kinds = new Map(raw.lines.toReversed().map(({ is, number }) => [number, is]));

  return SECTIONS.flatMap((section) => {
    const numbers = [...kinds].flatMap(([number, is]) => (is === section ? [number] : []));

    return [...new Set(readPieces({ numbers, pieces }))]
      .filter((text) => !names.has(squash(text)) && !CONTACT.test(text))
      .map((text) => ({ section, text }));
  });
}

function toReading({
  page,
  products,
  raw,
}: {
  page: string;
  products: readonly string[];
  raw: Raw;
}): ReadJobPosting {
  const title = raw.isOpen ? copyFrom(page, raw.title) : null;

  if (!title) {
    return NO_JOB;
  }

  const lines = readLines({ page, raw, title });

  // With nothing the page really asks for, what applicants know was made up.
  const known = lines.some(({ section }) => section === "asks")
    ? toPlainLine(raw.applicantsKnow)
    : null;

  return {
    applicantsKnow: known && !ADDRESS.test(known) ? known : null,
    facts: readFacts({ page, raw }),
    isOpen: true,
    language: LANGUAGE_CODE_PATTERN.test(raw.language) ? getBaseLanguage(raw.language) : null,
    lines,
    place: copyFrom(page, raw.place),
    products: products.filter((_name, index) => raw.products.includes(index + 1)),
    title,
  };
}

/** Which of a posting's own lines say what, and the facts it states. */
export async function readJobPosting({
  analytics,
  model = defaultModel,
  page,
  products,
  reasoning = defaultReasoning,
  useFallback = true,
}: ReadJobPostingParams) {
  const userPrompt = formatUntrustedInput({
    PAGE: toNumberedPage(listPostingPieces(page)),
    PRODUCTS: products.map((name, index) => `${index + 1}. ${name}`).join("\n") || "(None.)",
  });

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("read-job-posting"),
    systemPrompt,
    task: "read-job-posting",
    useFallback,
    userPrompt,
  });

  return {
    data: toReading({ page, products, raw: result.output }),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
