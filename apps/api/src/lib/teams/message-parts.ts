import {
  type TeamsMessageFacts,
  type TeamsMessageKind,
} from "@zoonk/core/teams/messages/message-facts";
import { getExtracted } from "next-intl/server";

export type MessageWords = {
  action: { label: string; path: string };
  /** What it's about when that's several things. They're its headings, in place of a subject that only counts them. */
  items?: readonly { day: string | null; title: string }[];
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

/** The button of an email, to a page of the company. */
export async function openAt({
  company: { address },
  locale,
  path = "",
}: {
  company: { address: string };
  locale: string;
  path?: string;
}): Promise<{ label: string; path: string }> {
  const t = await getExtracted({ locale });

  return {
    label: t({ description: "Button in an email: opens the company's page.", message: "Open it" }),
    path: `/c/${address}${path}`,
  };
}
