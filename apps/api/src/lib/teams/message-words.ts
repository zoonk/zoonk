import {
  type TeamsMessageFacts,
  type TeamsMessageKind,
} from "@zoonk/core/teams/messages/message-facts";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { getExtracted } from "next-intl/server";

export type MessageWords = {
  action: { label: string; path: string };
  lines: string[];
  /** Under the button, small. */
  note?: string;
  subject: string;
  /** The subject when it says enough. */
  title?: string;
};

type Written<Kind extends TeamsMessageKind> = {
  company: { address: string; name: string };
  facts: TeamsMessageFacts[Kind];
  locale: string;
  personName: string;
};

type Writers = {
  [Kind in TeamsMessageKind]: (message: Written<Kind>) => Promise<MessageWords>;
};

function present(lines: readonly (string | null | false)[]): string[] {
  return lines.filter((line) => typeof line === "string");
}

function firstName(name: string): string {
  return name.trim().split(/\s+/u)[0] ?? name;
}

/** One for each kind of message, in the language of whoever gets it. */
export const MESSAGE_WRITERS: Writers = {
  answer: async ({ company, facts: { answer, by, question, title }, locale }) => {
    const t = await getExtracted({ locale });

    return {
      action: {
        label: t({
          description: "Button in an email: opens the company's page.",
          message: "Open it",
        }),
        path: `/c/${company.address}`,
      },
      lines: [
        t({
          description: "Email. Shows back the question somebody asked about a course.",
          message: "You asked: {question}",
          values: { question },
        }),
        answer,
      ],
      subject: by
        ? t({
            description: "Email subject. {name} answered a question about the course {title}.",
            message: "{name} answered you about {title}",
            values: { name: by, title },
          })
        : t({
            description: "Email subject. {title} is a course somebody asked about.",
            message: "Your answer about {title}",
            values: { title },
          }),
    };
  },

  approved: async ({ company, facts: { by }, locale }) => {
    const t = await getExtracted({ locale });

    return {
      action: {
        label: t({
          description: "Button in an email: opens the company's page.",
          message: "Open it",
        }),
        path: `/c/${company.address}`,
      },
      lines: present([
        by &&
          t({
            description: "Email. {name} is whoever said yes to somebody joining a company.",
            message: "{name} said yes.",
            values: { name: by },
          }),
      ]),
      subject: t({
        description: "Email subject. {company} is a company's name.",
        message: "You’re in at {company}",
        values: { company: company.name },
      }),
    };
  },

  asked: async ({ company, facts: { names }, locale }) => {
    const t = await getExtracted({ locale });

    return {
      action: {
        label: t({
          description: "Button in an email: opens the list of people waiting for a yes.",
          message: "See who",
        }),
        path: `/c/${company.address}/people/waiting`,
      },
      lines: [new Intl.ListFormat(locale, { type: "conjunction" }).format(names)],
      subject: t({
        description: "Email subject. {company} is a company's name.",
        message:
          "{count, plural, one {# person wants to join {company}} other {# people want to join {company}}}",
        values: { company: company.name, count: names.length },
      }),
    };
  },

  invite: async ({ company, facts, locale, personName }) => {
    const t = await getExtracted({ locale });
    const { buddy, first, from, lead, path } = facts;
    const helpers = [buddy, lead ?? from].filter((name) => name !== null);

    return {
      action: {
        label: t({
          description: "Button in an email: opens the company's page.",
          message: "Open it",
        }),
        path,
      },
      lines: present([
        first &&
          t({
            description: "Email to somebody new at a company. {title} is their first course.",
            message: "Your first course is {title}.",
            values: { title: first },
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
            message: "From {from}, for {name}. This link signs you in and works once, for 14 days.",
            values: { from, name: personName },
          })
        : t({
            description: "Small print of an email that signs somebody in. {name} is who it's for.",
            message: "For {name}. This link signs you in and works once, for 14 days.",
            values: { name: personName },
          }),
      subject: t({
        description: "Email subject. {company} is the company somebody starts at.",
        message: "Welcome to {company}",
        values: { company: company.name },
      }),
      title: t({
        description: "Title of an email. {name} is the first name of somebody new at a company.",
        message: "Welcome, {name}",
        values: { name: firstName(personName) },
      }),
    };
  },

  question: async ({ company, facts: { answerBy, from, question, title }, locale }) => {
    const t = await getExtracted({ locale });

    return {
      action: {
        label: t({
          description: "Button in an email: opens a question a colleague asked, to answer it.",
          message: "Answer",
        }),
        path: `/c/${company.address}/questions`,
      },
      lines: present([
        question,
        answerBy &&
          t({
            description: "Email. {day} is a date, such as January 8.",
            message: "They were told they’ll hear from you by {day}.",
            values: {
              day: formatIsoDate({
                isoDate: getIsoDay({ now: answerBy, timeZone: "UTC" }),
                locale,
                role: "sentence",
                today: getIsoDay({ now: answerBy, timeZone: "UTC" }),
              }),
            },
          }),
      ]),
      subject: from
        ? t({
            description: "Email subject. {name} is a colleague and {title} a course.",
            message: "{name} asked you about {title}",
            values: { name: from, title },
          })
        : t({
            description:
              "Email subject. {title} is a course. Whoever asked left their name off, on purpose.",
            message: "A question for you about {title}",
            values: { title },
          }),
    };
  },
};
