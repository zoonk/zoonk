import {
  type TeamsMessageFacts,
  type TeamsMessageKind,
} from "@zoonk/core/teams/messages/message-facts";
import { getExtracted } from "next-intl/server";

export type MessageWords = {
  action: { label: string; path: string };
  lines: string[];
  note?: string;
  subject: string;
  /** The subject when it says enough. */
  title?: string;
};

export type Written<Kind extends TeamsMessageKind> = {
  company: { address: string; name: string };
  facts: TeamsMessageFacts[Kind];
  locale: string;
  personName: string;
};

export function present(lines: readonly (string | null | false)[]): string[] {
  return lines.filter((line) => typeof line === "string");
}

/** Days are UTC midnights. */
export function writeDay(day: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
    weekday: "long",
  }).format(day);
}

export async function writeOpen(locale: string): Promise<string> {
  const t = await getExtracted({ locale });

  return t({ description: "Button in an email: opens the company's page.", message: "Open it" });
}
