import { type ExamDaysFinding } from "@zoonk/ai/tasks/research/find-exam-days";
import { type ExamDate, type ExamEdition } from "./blueprint-contract";
import { isPassageExactlyInDocument, normalizeText } from "./passage-check";

type FoundDays = Exclude<ExamDaysFinding, { status: "unknown" }>;

const YEAR_LENGTH = 4;

function toDay(date: Date): string {
  return date.toISOString().slice(0, "YYYY-MM-DD".length);
}

/** The notice has no exam day ahead for learners to pace their study for. */
export function hasNoExamDayAhead({ edition, now }: { edition: ExamEdition; now: Date }): boolean {
  const today = toDay(now);
  return !edition.dates.some((date) => date.kind === "exam" && date.date >= today);
}

/** The quote names the year, so it can't be another edition's line. */
export function statesYear({ passage, year }: { passage: string; year: number | string }): boolean {
  return new RegExp(`(?<!\\d)${year}(?!\\d)`, "u").test(passage);
}

/** A heading and the row under it, joined by "…", are the document's own words, in its order. */
function isQuoted({ passage, text }: { passage: string; text: string }): boolean {
  const parts = passage
    .split("…")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  const document = normalizeText(text);

  const end = parts.reduce<number | null>((after, part) => {
    const at = after === null ? -1 : document.indexOf(normalizeText(part), after);
    return at < 0 ? null : at + 1;
  }, 0);

  return (
    parts.length > 0 &&
    end !== null &&
    parts.every((part) => isPassageExactlyInDocument({ passage: part, text }))
  );
}

/** The quoted line itself states the day of the month, so a real line can't carry another day. */
function statesDay({ date, passage }: { date: string; passage: string }): boolean {
  const line = passage.split("…").at(-1) ?? "";
  const day = Number(date.slice("YYYY-MM-".length));
  return new RegExp(`(?<!\\d)0?${day}(?!\\d)`, "u").test(line);
}

const GOVERNMENT_LABELS = new Set(["go", "gob", "gouv", "gov", "govt"]);
const COUNTRY_CODE_LENGTH = 2;
const SHORT_SECOND_LEVEL = 3;

function toHost(url: string | null): string | null {
  return url
    ? (URL.parse(url)
        ?.hostname.toLowerCase()
        .replace(/^www\./u, "") ?? null)
    : null;
}

function toSite(host: string): string {
  const labels = host.split(".");
  const [tld = "", second = ""] = labels.toReversed();

  const keeps =
    labels.length > 2 && tld.length === COUNTRY_CODE_LENGTH && second.length <= SHORT_SECOND_LEVEL
      ? 3
      : 2;

  return labels.slice(-keeps).join(".");
}

function isGovernmentHost(host: string): boolean {
  const [tld = "", second = ""] = host.split(".").toReversed();
  return tld === "gov" || (tld.length === COUNTRY_CODE_LENGTH && GOVERNMENT_LABELS.has(second));
}

/** A timetable counts only from the exam's own sites (its notice's and sources') or a government's. */
export function isOfficialHost({
  knownUrls,
  url,
}: {
  knownUrls: readonly (string | null)[];
  url: string | null;
}): boolean {
  const host = toHost(url);

  if (!host) {
    return false;
  }

  const sites = knownUrls.flatMap((known) => {
    const knownHost = toHost(known);
    return knownHost ? [toSite(knownHost)] : [];
  });

  return isGovernmentHost(host) || sites.includes(toSite(host));
}

function isDayStated({
  day,
  edition,
  status,
  text,
  today,
}: {
  day: FoundDays["dates"][number];
  edition: ExamEdition;
  status: FoundDays["status"];
  text: string;
  today: string;
}): boolean {
  const isThisEdition = status !== "lastSitting";

  return (
    isQuoted({ passage: day.passage, text }) &&
    statesDay({ date: day.date, passage: day.passage }) &&
    statesYear({ passage: day.passage, year: day.date.slice(0, YEAR_LENGTH) }) &&
    (!isThisEdition ||
      edition.year === null ||
      statesYear({ passage: day.passage, year: edition.year })) &&
    (status !== "official" || day.date >= today) &&
    (status !== "lastSitting" || day.date < today)
  );
}

/**
 * The days the finding's document states, as the edition's cited days, or null when the document
 * has no text or any day isn't stated as found: last year's order can't pass as this year's.
 */
export function toStatedExamDays({
  edition,
  finding,
  now,
  sourceId,
  text,
}: {
  edition: ExamEdition;
  finding: FoundDays;
  now: Date;
  sourceId: string;
  text: string | null;
}): ExamDate[] | null {
  const today = toDay(now);

  if (
    !text ||
    !finding.dates.every((day) =>
      isDayStated({ day, edition, status: finding.status, text, today }),
    )
  ) {
    return null;
  }

  return finding.dates.map((day) => ({
    citation: { passage: day.passage, sourceId },
    date: day.date,
    kind: "exam",
    label: day.label,
    startTime: null,
  }));
}

function basisYear(dates: readonly ExamDate[]): number | null {
  const first = dates.map((date) => date.date).toSorted()[0];
  return first ? Number(first.slice(0, YEAR_LENGTH)) : null;
}

/** A basis moves only to a later year, so a run that misses this year's draft can't undo it. */
export function isNewerBasis({
  next,
  stored,
}: {
  next: readonly ExamDate[];
  stored: readonly ExamDate[];
}): boolean {
  const storedYear = basisYear(stored);
  const nextYear = basisYear(next);

  return nextYear !== null && (storedYear === null || nextYear > storedYear);
}
