import { readFile } from "node:fs/promises";
import { pl } from "../../../../apps/main/src/lib/public/examples/sets/pl.ts";
import emails from "../../../auth/src/translations/pl.json" with { type: "json" };
import { spaced } from "./spacing.ts";

function checkValues(value: unknown, path: string): string[] {
  if (typeof value === "string") {
    return spaced({ locale: "pl", text: value }) === value ? [] : [path];
  }

  if (!value || typeof value !== "object") {
    return [];
  }

  return Object.entries(value).flatMap(([key, child]) => checkValues(child, `${path}.${key}`));
}

async function checkPage(page: string) {
  const path = `apps/main/src/app/[lang]/(instant)/${page}/pl.mdx`;
  const source = await readFile(new URL(`../../../../${path}`, import.meta.url), "utf8");
  const prose = source.replaceAll(/<code>[\s\S]*?<\/code>|<[^>]+>|\]\([^)]+\)/gu, " ");

  return prose.split("\n").flatMap((line, index) => checkValues(line, `${path}:${index + 1}`));
}

export async function checkPolishCopy() {
  const [privacy, terms] = await Promise.all([checkPage("privacy"), checkPage("terms")]);

  return [
    ...checkValues(emails, "auth/translations/pl.json"),
    ...checkValues(pl, "examples/sets/pl.ts"),
    ...privacy,
    ...terms,
  ];
}
