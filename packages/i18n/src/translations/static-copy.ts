import { readFile } from "node:fs/promises";
import { en } from "../../../../apps/main/src/lib/public/examples/sets/en.ts";
import { fr } from "../../../../apps/main/src/lib/public/examples/sets/fr.ts";
import { pl } from "../../../../apps/main/src/lib/public/examples/sets/pl.ts";
import englishEmails from "../../../auth/src/translations/en.json" with { type: "json" };
import frenchEmails from "../../../auth/src/translations/fr.json" with { type: "json" };
import polishEmails from "../../../auth/src/translations/pl.json" with { type: "json" };
import { hasStraightApostrophe } from "./english-copy.ts";
import { spaced } from "./spacing.ts";

type Locale = "en" | "fr" | "pl";

const EMAILS = { en: englishEmails, fr: frenchEmails, pl: polishEmails };
const EXAMPLES = { en, fr, pl };

function checkValues(locale: Locale, value: unknown, path: string): string[] {
  if (typeof value === "string") {
    const problem =
      locale === "en" ? hasStraightApostrophe(value) : spaced({ locale, text: value }) !== value;

    return problem ? [path] : [];
  }

  if (!value || typeof value !== "object") {
    return [];
  }

  return Object.entries(value).flatMap(([key, child]) =>
    checkValues(locale, child, `${path}.${key}`),
  );
}

async function checkPage(locale: Locale, page: string) {
  const path = `apps/main/src/app/[lang]/${page}/${locale}.mdx`;
  const source = await readFile(new URL(`../../../../${path}`, import.meta.url), "utf8");
  const prose = source.replaceAll(/<code>[\s\S]*?<\/code>|<[^>]+>|\]\([^)]+\)/gu, " ");

  return prose
    .split("\n")
    .flatMap((line, index) => checkValues(locale, line, `${path}:${index + 1}`));
}

export async function checkStaticCopy(locale: Locale) {
  const [privacy, terms] = await Promise.all([
    checkPage(locale, "privacy"),
    checkPage(locale, "terms"),
  ]);

  return [
    ...checkValues(locale, EMAILS[locale], `auth/translations/${locale}.json`),
    ...checkValues(locale, EXAMPLES[locale], `examples/sets/${locale}.ts`),
    ...privacy,
    ...terms,
  ];
}
