import { readFile } from "node:fs/promises";
import { en } from "../../../../apps/main/src/lib/public/examples/sets/en.ts";
import emails from "../../../auth/src/translations/en.json" with { type: "json" };

const LITERAL = /`[^`]*`|<code>[\s\S]*?<\/code>|\]\([^)]+\)/gu;
const APOSTROPHE = /[\p{L}\d}]'{1,2}(?:s|d|ll|m|re|t|ve)\b|s'{1,2}(?=\s|[.,!?;:]|$)|s''\}/iu;

export function hasStraightApostrophe(english: string) {
  return APOSTROPHE.test(english.replaceAll(LITERAL, " "));
}

function checkValues(value: unknown, path: string): string[] {
  if (typeof value === "string") {
    return hasStraightApostrophe(value) ? [path] : [];
  }

  if (!value || typeof value !== "object") {
    return [];
  }

  return Object.entries(value).flatMap(([key, child]) => checkValues(child, `${path}.${key}`));
}

async function checkPage(page: string) {
  const path = `apps/main/src/app/[lang]/${page}/en.mdx`;
  const text = await readFile(new URL(`../../../../${path}`, import.meta.url), "utf8");

  return text.split("\n").flatMap((line, index) => checkValues(line, `${path}:${index + 1}`));
}

export async function checkEnglishCopy() {
  const [privacy, terms] = await Promise.all([checkPage("privacy"), checkPage("terms")]);

  return [
    ...checkValues(emails, "auth/translations/en.json"),
    ...checkValues(en, "examples/sets/en.ts"),
    ...privacy,
    ...terms,
  ];
}
