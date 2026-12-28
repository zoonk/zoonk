import { type OpeningEmployment } from "@zoonk/db/enums";
import { parseJsonOrNull } from "@zoonk/utils/json";
import { z } from "zod";
import { readHtmlLines, readStructuredData } from "../../../library/products/page-tags";
import { NO_FACTS, type OpeningFacts, isPastDay } from "./opening-facts";

const REMOTE = "TELECOMMUTE";
const MAX_TITLE = 160;
const MAX_PLACE = 120;
/** A long posting is about 10,000 characters. */
export const MAX_POSTING_TEXT = 30_000;
/** Its markup comes with it, some of it escaped twice. */
const MAX_MARKUP = 200_000;

const text = z.string().trim().min(1);
/** A page fills in what it leaves open with an empty text or a zero. */
const amountOrNone = z
  .unknown()
  .optional()
  .transform((value) => {
    const amount = z.coerce
      .number()
      .positive()
      .safeParse(value ?? 0);

    return amount.data;
  });

const named = z.union([text, z.object({ name: text }).transform(({ name }) => name)]);

const postingSchema = z.looseObject({ description: text, title: text.max(MAX_TITLE) });
const addressSchema = z.object({ address: z.record(z.string(), z.unknown()) });

type Declared = Record<string, unknown>;

/** Every field may hold one value or a list. */
function toList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [value];
}

/** What a page leaves out or writes in its own way is left out here too. */
function readAll<Value>(schema: z.ZodType<Value>, value: unknown): Value[] {
  return toList(value).flatMap((item) => {
    const read = schema.safeParse(item);
    return read.success ? [read.data] : [];
  });
}

export type JobPosting = {
  /** Null for each one its data doesn't say. */
  facts: OpeningFacts;
  /** Past the last day the company takes applications. */
  isExpired: boolean;
  /** Where the job is, or where a remote one takes people from. */
  place: string | null;
  text: string;
  title: string;
};

/** Everything the page declares, a list or an `@graph` opened up. */
function listDeclared(value: unknown): unknown[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => listDeclared(item));
  }

  const graph = z.object({ "@graph": z.array(z.unknown()) }).safeParse(value).data;
  return graph ? graph["@graph"].flatMap((item) => listDeclared(item)) : [value];
}

function readPlaces(posting: Declared): string[] {
  return readAll(addressSchema, posting.jobLocation).map(({ address }) => {
    const [town] = [
      ...readAll(text, address.addressLocality),
      ...readAll(text, address.addressRegion),
    ];

    const [country] = readAll(named, address.addressCountry);
    return [town, country].filter(Boolean).join(", ");
  });
}

function toPlace({ isRemote, posting }: { isRemote: boolean; posting: Declared }): string | null {
  const takenFrom = isRemote ? readAll(named, posting.applicantLocationRequirements) : [];
  const places = takenFrom.length > 0 ? takenFrom : readPlaces(posting);
  const joined = [...new Set(places.filter(Boolean))].join(" · ");

  return joined && joined.length <= MAX_PLACE ? joined : null;
}

const EMPLOYMENT: Readonly<Record<string, OpeningEmployment>> = {
  CONTRACT: "contract",
  CONTRACTOR: "contract",
  FULLTIME: "fullTime",
  INTERN: "internship",
  INTERNSHIP: "internship",
  PARTTIME: "partTime",
  TEMPORARY: "temporary",
};

const PAY_PERIOD = { HOUR: "hour", MONTH: "month", YEAR: "year" } as const;

/** One the company offers either way, such as full or part time, is neither. */
function readEmployment(posting: Declared): OpeningEmployment | null {
  const [only, ...others] = new Set(
    readAll(text, posting.employmentType).map((name) =>
      name.toUpperCase().replaceAll(/[^A-Z]/gu, ""),
    ),
  );

  return (only && others.length === 0 && EMPLOYMENT[only]) || null;
}

const paySchema = z
  .object({
    currency: z.string().regex(/^[A-Za-z]{3}$/u),
    value: z.object({
      maxValue: amountOrNone,
      minValue: amountOrNone,
      unitText: z
        .string()
        .toUpperCase()
        .pipe(z.enum(["HOUR", "MONTH", "YEAR"])),
      value: amountOrNone,
    }),
  })
  .transform(({ currency, value }) => {
    const min = value.minValue ?? value.value ?? value.maxValue ?? null;
    const max = value.maxValue ?? value.value ?? value.minValue ?? null;

    return min !== null && max !== null && min <= max
      ? {
          payCurrency: currency.toUpperCase(),
          payMax: max,
          payMin: min,
          payPeriod: PAY_PERIOD[value.unitText],
        }
      : {};
  });

function readDay(value: unknown): string | null {
  const [written] = readAll(text, value);
  const day = written && /^\d{4}-\d{2}-\d{2}/u.exec(written)?.[0];
  return day && !Number.isNaN(Date.parse(day)) ? day : null;
}

function readFacts(posting: Declared): OpeningFacts {
  return {
    ...NO_FACTS,
    ...readAll(paySchema, posting.baseSalary)[0],
    closesOn: readDay(posting.validThrough),
    employment: readEmployment(posting),
    postedOn: readDay(posting.datePosted),
    workMode: posting.jobLocationType === REMOTE ? "remote" : null,
  };
}

/** Some sites escape the description's own markup, and some write it with no markup at all. */
function toWords(description: string): string {
  const html = description.slice(0, MAX_MARKUP);

  const words = readHtmlLines({
    html: html.includes("<") ? html : html.replaceAll("\n", "<br>"),
    limit: MAX_MARKUP,
  });

  return words.includes("</")
    ? readHtmlLines({ html: words, limit: MAX_POSTING_TEXT })
    : words.slice(0, MAX_POSTING_TEXT);
}

/**
 * The job a page says it's about in its own structured data (schema.org's JobPosting), which most
 * job sites write for search engines. Null when it has none, or more than one, as a list page does.
 */
export function readJobPosting({ html, now }: { html: string; now: Date }): JobPosting | null {
  const declared = readStructuredData(html).flatMap((json) => listDeclared(parseJsonOrNull(json)));

  const postings = declared.flatMap((item) => {
    const read = postingSchema.safeParse(item);
    return read.success && toList(read.data["@type"]).includes("JobPosting") ? [read.data] : [];
  });

  const [posting] = postings;

  if (!posting || postings.length > 1) {
    return null;
  }

  const facts = readFacts(posting);

  return {
    facts,
    isExpired: isPastDay({ day: facts.closesOn, now }),
    place: toPlace({ isRemote: facts.workMode === "remote", posting }),
    text: toWords(posting.description),
    title: posting.title,
  };
}
