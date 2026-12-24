import { getExtracted } from "next-intl/server";
import { type MessageWords, type Written, present, writeDay, writeOpen } from "./message-parts";

/** To somebody who was given a first month, once, however many things are in it. */
export async function writeFirstMonth({
  company,
  facts: { by, startsOn },
  locale,
}: Written<"firstMonth">): Promise<MessageWords> {
  const t = await getExtracted({ locale });

  return {
    action: { label: await writeOpen(locale), path: `/c/${company.address}` },
    lines: present([
      by &&
        t({
          description: "Email. {name} is whoever gave somebody a course or something to do.",
          message: "From {name}.",
          values: { name: by },
        }),
      t({
        description:
          "Email about somebody's first month in a job. {day} is a date, such as Friday, January 15.",
        message: "It starts on {day}. Each day shows only what’s for that day.",
        values: { day: writeDay(startsOn, locale) },
      }),
    ]),
    subject: t({
      description: "Email subject. {company} is a company's name.",
      message: "Your first month at {company}",
      values: { company: company.name },
    }),
  };
}

/** To whoever makes somebody new's place ready, meets them or answers about them today. */
export async function writeNewPeople({
  company,
  facts: { items },
  locale,
}: Written<"newPeople">): Promise<MessageWords> {
  const t = await getExtracted({ locale });
  const names = [...new Set(items.map(({ name }) => name))];
  const [first] = names;

  return {
    action: { label: await writeOpen(locale), path: `/c/${company.address}` },
    lines: items.map(({ name, title }) => (names.length > 1 ? `${name}: ${title}` : title)),
    subject:
      names.length === 1 && first
        ? t({
            description:
              "Email subject, over a list of things to do for somebody new at work. {name} is that person.",
            message: "For {name}, who’s new",
            values: { name: first },
          })
        : t({
            description: "Email subject, over a list of things to do for people new at work.",
            message: "{count, plural, one {For # new person} other {For # new people}}",
            values: { count: names.length },
          }),
  };
}

/** Each week, until the day somebody said, to whoever helps a new person settle in. */
export async function writeBuddy({
  company,
  facts: { name },
  locale,
}: Written<"buddy">): Promise<MessageWords> {
  const t = await getExtracted({ locale });

  return {
    action: { label: await writeOpen(locale), path: `/c/${company.address}` },
    lines: [
      t({
        description: "Email to whoever helps a new person at work settle in.",
        message: "A short talk is enough. What’s going well, and what’s still confusing?",
      }),
    ],
    subject: t({
      description:
        "Email subject to whoever helps a new person at work settle in. {name} is the new person.",
      message: "Meet {name} this week",
      values: { name },
    }),
  };
}
