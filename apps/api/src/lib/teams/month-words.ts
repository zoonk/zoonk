import { type TeamsMessageFacts } from "@zoonk/core/teams/messages/message-facts";
import { getExtracted } from "next-intl/server";
import { type MessageWords, type Written, openAt, present, writeDay } from "./message-parts";

export async function writeFirstMonth({
  company,
  facts: { by, startsOn },
  locale,
}: Pick<Written<"given">, "company" | "locale"> & {
  facts: Extract<TeamsMessageFacts["given"], { kind: "month" }>["month"];
}): Promise<MessageWords> {
  const t = await getExtracted({ locale });

  return {
    action: await openAt({ company, locale }),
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

export async function writeNewPeople({
  company,
  facts: { items },
  locale,
}: Written<"newPeople">): Promise<MessageWords> {
  const t = await getExtracted({ locale });
  const names = [...new Set(items.map(({ name }) => name))];
  const [first] = names;

  return {
    action: await openAt({ company, locale }),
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

export async function writeBuddy({
  company,
  facts: { name },
  locale,
}: Written<"buddy">): Promise<MessageWords> {
  const t = await getExtracted({ locale });

  return {
    action: await openAt({ company, locale }),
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
