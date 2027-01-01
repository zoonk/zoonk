import { type TeamsMessageFacts } from "@zoonk/core/teams/messages/message-facts";
import { getExtracted } from "next-intl/server";
import { type MessageWords, type Written, openAt, present, writeDay } from "./message-parts";
import { writeFirstMonth } from "./month-words";

type GivenThing = Extract<TeamsMessageFacts["given"], { kind: "things" }>["things"][number];

/** A subject has room for these. All of them are in the email. */
const NAMED = 3;

function nameThing({ language, title }: GivenThing, locale: string): string {
  const names = new Intl.DisplayNames(locale, { type: "language" });
  return title ?? names.of(language ?? locale) ?? "";
}

/** One is said with its day under it, and several as a list of them, each with its own. */
export async function writeGiven({
  company,
  facts,
  locale,
}: Written<"given">): Promise<MessageWords> {
  if (facts.kind === "month") {
    return writeFirstMonth({ company, facts: facts.month, locale });
  }

  const t = await getExtracted({ locale });
  const { things } = facts;
  const titles = things.map((thing) => nameThing(thing, locale));
  const [first] = things;
  const only = things.length === 1 ? first : null;
  const by = things.every((thing) => thing.by === first?.by) ? first?.by : null;
  const list = new Intl.ListFormat(locale, { style: "short", type: "unit" });
  const named = list.format(titles.slice(0, NAMED));

  const days = things.map(({ dueOn }, index) =>
    dueOn ? `${titles[index]}: ${writeDay(dueOn, locale)}` : (titles[index] ?? null),
  );

  return {
    action: await openAt({ company, locale, path: only?.path }),
    lines: present([
      by
        ? t({
            description: "Email. {name} is whoever gave somebody a course or something to do.",
            message: "From {name}.",
            values: { name: by },
          })
        : null,
      ...(only
        ? [
            only.dueOn &&
              t({
                description: "Email. {day} is a date, such as Friday, January 15.",
                message: "It’s for {day}.",
                values: { day: writeDay(only.dueOn, locale) },
              }),
          ]
        : days),
    ]),
    subject: (titles.length > NAMED ? `${named}…` : named) || company.name,
  };
}
