import { type CvReading } from "./read-cv";

type CvRole = CvReading["roles"][number];
type CvProject = CvReading["projects"][number];

const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+\.[\p{L}]{2,}/u;

/** Seven digits or more, with what people write between them: a phone, a document, a bank account. */
const PRIVATE_NUMBER = /(?:\p{Nd}[\s().+/·・\p{Pd}]{0,3}){7,}/u;

const YEARS_TO_YEARS = /\b(?:19|20)\d{2}\s?[/\p{Pd}]\s?(?:19|20)\d{2}\b/gu;

/** Addresses that are somebody's phone number. */
const PHONE_LINK = /^tel:|\b(?:wa\.me|whatsapp\.com|(?:t|telegram)\.me\/\+)|[&?]phone=/iu;

const PROTOCOL = /^https?:\/\//iu;

/** Years counted by an emperor's reign, which the reading turns into common ones. */
const ERA_YEAR = /(?:令和|平成|昭和|[RHS])\s?\.?(?:元|\d{1,2})\s?(?:年|[./-])/u;

const LAST_DIGITS = -2;
const FIRST_YEAR = 1900;
const LAST_YEAR = 2100;

/** Letters and digits alone, since a file's text breaks words and loses its punctuation anywhere. */
function squash(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]/gu, "");
}

function hasPrivateNumbers(text: string): boolean {
  const plain = text.normalize("NFKC");
  return EMAIL.test(plain) || PRIVATE_NUMBER.test(plain.replaceAll(YEARS_TO_YEARS, " "));
}

function createCopyCheck(cv: string) {
  const whole = squash(cv);

  return (words: string) => {
    const squashed = squash(words);
    return squashed.length > 0 && whole.includes(squashed) && !hasPrivateNumbers(words);
  };
}

/** A degree and its subject often stand apart in a file, so a title may join them in its own order. */
function createTitleCheck(cv: string) {
  const isCopied = createCopyCheck(cv);

  return (title: string) => {
    const words = title.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    return words.length > 0 && !hasPrivateNumbers(title) && words.every((word) => isCopied(word));
  };
}

function createYearCheck(cv: string) {
  const digits = new Set(cv.normalize("NFKC").match(/\d+/gu));
  const countsByEra = ERA_YEAR.test(cv.normalize("NFKC"));

  return (year: number | null) =>
    year !== null &&
    year >= FIRST_YEAR &&
    year <= LAST_YEAR &&
    (countsByEra || digits.has(String(year)) || digits.has(String(year).slice(LAST_DIGITS)));
}

/** A line is written about the CV, not copied, so only its numbers can be held against it. */
function keepLine({ cv, line }: { cv: string; line: string | null }): string | null {
  if (!line || hasPrivateNumbers(line)) {
    return null;
  }

  const digits = new Set(cv.normalize("NFKC").match(/\d+/gu));
  const numbers = line.normalize("NFKC").match(/\d+/gu) ?? [];

  return numbers.every((number) => digits.has(number)) ? line : null;
}

function keepDates({ hasYear, role }: { hasYear: (year: number | null) => boolean; role: CvRole }) {
  const started = hasYear(role.startedYear);
  const ended = !role.isCurrent && hasYear(role.endedYear);
  const startedYear = started ? role.startedYear : null;
  const endedYear = ended ? role.endedYear : null;
  const isReversed = startedYear !== null && endedYear !== null && startedYear > endedYear;

  return {
    endedMonth: ended && !isReversed ? role.endedMonth : null,
    endedYear: isReversed ? null : endedYear,
    startedMonth: started ? role.startedMonth : null,
    startedYear,
  };
}

function toHttps(link: string): string | null {
  const url = `https://${link.replace(PROTOCOL, "")}`;
  return URL.canParse(url) && new URL(url).hostname.includes(".") ? url : null;
}

function unique(items: readonly string[]): string[] {
  return [...new Map(items.map((item) => [squash(item), item])).values()];
}

/**
 * What a reading may keep: names, titles, years and addresses the CV's text really has. Anything the
 * model made up, and anything private that slipped into a row, goes.
 */
export function keepWhatCvSays({ cv, reading }: { cv: string; reading: CvReading }): CvReading {
  const isCopied = createCopyCheck(cv);
  const isTitle = createTitleCheck(cv);
  const hasYear = createYearCheck(cv);

  const roles = reading.roles
    .filter((role) => isTitle(role.title) && isCopied(role.placeName))
    .map((role) => ({
      ...role,
      ...keepDates({ hasYear, role }),
      line: keepLine({ cv, line: role.line }),
    }));

  const hasLink = (link: string) =>
    !EMAIL.test(link) &&
    !PHONE_LINK.test(link.normalize("NFKC")) &&
    squash(cv).includes(squash(link.replace(PROTOCOL, "")));

  const places = new Set(roles.map((role) => role.placeName));

  const toProject = (project: CvProject): CvProject => ({
    line: keepLine({ cv, line: project.line }),
    placeName: project.placeName && places.has(project.placeName) ? project.placeName : null,
    title: project.title,
    url: project.url && hasLink(project.url) ? toHttps(project.url) : null,
  });

  return {
    links: unique(
      reading.links
        .filter((link) => hasLink(link))
        .map((link) => toHttps(link))
        .filter((link) => link !== null),
    ),
    projects: reading.projects
      .filter((project) => isCopied(project.title))
      .map((project) => toProject(project)),
    roles,
    skills: unique(reading.skills.filter((skill) => isCopied(skill))),
  };
}
