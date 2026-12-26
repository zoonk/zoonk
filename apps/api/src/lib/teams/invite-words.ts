import { getFirstName } from "@zoonk/utils/first-name";
import { getExtracted } from "next-intl/server";
import { type MessageWords, type Written, present, writeDay } from "./message-parts";

/** Whoever has worked there for years is nobody to welcome. */
export async function writeInvite({
  company,
  facts,
  locale,
  personName,
}: Written<"invite">): Promise<MessageWords> {
  const t = await getExtracted({ locale });
  const { buddy, from, lead, startsOn, waits } = facts;
  const helpers = [buddy, lead ?? from].filter((name) => name !== null);

  return {
    action: {
      label: t({
        description: "Button in an email: opens the company's page.",
        message: "Open it",
      }),
      path: "",
    },
    lines: present([
      startsOn &&
        t({
          description:
            "Email to somebody new at a company. {day} is their first day of work, such as Monday, January 4.",
          message: "You start on {day}.",
          values: { day: writeDay(startsOn, locale) },
        }),
      waits.length > 0 &&
        t({
          description:
            "Email to somebody a company added. {titles} is a list of the courses they were given, such as “Fire safety and First aid”.",
          message: "Waiting for you: {titles}.",
          values: { titles: new Intl.ListFormat(locale, { type: "conjunction" }).format(waits) },
        }),
      helpers.length > 0 &&
        t({
          description:
            "Email to somebody new at a company. {names} is one or two people they can turn to.",
          message: "If you have a question, ask {names}.",
          values: {
            names: new Intl.ListFormat(locale, { type: "disjunction" }).format([
              ...new Set(helpers),
            ]),
          },
        }),
    ]),
    note: from
      ? t({
          description:
            "Small print of an email that signs somebody in. {from} invited them, {name} is who it's for.",
          message: "From {from}, for {name}. The link works once, in the next 14 days.",
          values: { from, name: personName },
        })
      : t({
          description: "Small print of an email that signs somebody in. {name} is who it's for.",
          message: "For {name}. The link works once, in the next 14 days.",
          values: { name: personName },
        }),
    subject: startsOn
      ? t({
          description: "Email subject. {company} is the company somebody starts at.",
          message: "Welcome to {company}",
          values: { company: company.name },
        })
      : t({
          description:
            "Email subject to somebody whose company just started to train its people here. {company} is where they already work.",
          message: "Your training at {company}",
          values: { company: company.name },
        }),
    title: startsOn
      ? t({
          description: "Title of an email. {name} is the first name of somebody new at a company.",
          message: "Welcome, {name}",
          values: { name: getFirstName(personName) },
        })
      : t({
          description: "Title of an email. {name} is a first name.",
          message: "Hi, {name}",
          values: { name: getFirstName(personName) },
        }),
  };
}
