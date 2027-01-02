import { type TeamsMessageFacts } from "@zoonk/core/teams/messages/message-facts";
import { capitalizeFirst } from "@zoonk/utils/string";
import { getExtracted } from "next-intl/server";
import { type MessageWords, type Written, openAt, present, writeDay } from "./message-parts";
import { writeFirstMonth } from "./month-words";

type GivenThing = TeamsMessageFacts["given"]["things"][number];

function nameThing({ language, title }: GivenThing, locale: string): string {
  const names = new Intl.DisplayNames(locale, { type: "language" });
  return title ?? names.of(language ?? locale) ?? "";
}

function listItems(things: readonly GivenThing[], locale: string): MessageWords["items"] {
  return things.map((thing) => ({
    day: thing.dueOn && capitalizeFirst(writeDay(thing.dueOn, locale)),
    title: nameThing(thing, locale),
  }));
}

/**
 * Several are named one under the other, each with its day. A subject is cut after a few words, so it has the first one
 * and how many more.
 */
export async function writeGiven({
  company,
  facts,
  locale,
}: Written<"given">): Promise<MessageWords> {
  const { month, things } = facts;

  if (month) {
    const words = await writeFirstMonth({ company, facts: month, locale });
    const { subject } = words;

    return things.length > 0
      ? {
          ...words,
          items: listItems(things, locale),
          subject: `${subject} +${things.length}`,
          title: subject,
        }
      : words;
  }

  const t = await getExtracted({ locale });
  const [first, ...others] = things;
  const by = things.every((thing) => thing.by === first?.by) ? first?.by : null;
  const name = first ? nameThing(first, locale) : company.name;

  const from = by
    ? t({
        description: "Email. {name} is whoever gave somebody a course or something to do.",
        message: "From {name}.",
        values: { name: by },
      })
    : null;

  if (others.length > 0) {
    return {
      action: await openAt({ company, locale }),
      items: listItems(things, locale),
      lines: present([from]),
      subject: `${name} +${others.length}`,
    };
  }

  return {
    action: await openAt({ company, locale, path: first?.path }),
    lines: present([
      from,
      first?.dueOn
        ? t({
            description: "Email. {day} is a date, such as Friday, January 15.",
            message: "It’s for {day}.",
            values: { day: writeDay(first.dueOn, locale) },
          })
        : null,
    ]),
    subject: name,
  };
}
