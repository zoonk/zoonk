import {
  type TeamsMessageFacts,
  type TeamsMessageKind,
} from "@zoonk/core/teams/messages/message-facts";
import { getBillingPath } from "@zoonk/core/teams/money/billing-paths";
import { formatPrice } from "@zoonk/utils/currency";
import { getFormattingLocale } from "@zoonk/utils/locale";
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

/** A day as the person reads it. Days are UTC midnights. */
function writeDay(day: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
    weekday: "long",
  }).format(day);
}

async function writeOpen(locale: string): Promise<string> {
  const t = await getExtracted({ locale });

  return t({ description: "Button in an email: opens the company's page.", message: "Open it" });
}

/** One for each kind of message, in the language of whoever gets it. */
export const MESSAGE_WRITERS: Writers = {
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

  bill: async ({ company, facts, locale }) => {
    const t = await getExtracted({ locale });
    const spent = formatPrice(facts.aiCents, facts.currency, locale);
    const limit = formatPrice(facts.limitCents ?? 0, facts.currency, locale);

    const day = new Intl.DateTimeFormat(getFormattingLocale(locale), {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    }).format(facts.until);

    const said = {
      limitNear: {
        line: t({
          description: "Email to a company's owner. Both are amounts of money, for AI this month.",
          message: "Your team has used {spent} of the {limit} you set for this month.",
          values: { limit, spent },
        }),
        subject: t({
          description: "Email subject. {company} is a company's name.",
          message: "{company} is close to its limit on AI",
          values: { company: company.name },
        }),
      },
      limitReached: {
        line: t({
          description:
            "Email to a company's owner, whose limit on AI is full. {limit} is an amount of money.",
          message:
            "You set {limit} a month. New practice and new lessons wait for next month. What has a date still starts, and what people already started goes on.",
          values: { limit },
        }),
        subject: t({
          description: "Email subject. {company} is a company's name.",
          message: "{company} reached its limit on AI",
          values: { company: company.name },
        }),
      },
      paymentFailed: {
        line: t({
          description: "Email to a company's owner. {day} is a day, such as December 29.",
          message:
            "Update your card by {day}. After that, nothing new starts until it’s paid. Everybody keeps what they already have.",
          values: { day },
        }),
        subject: t({
          description: "Email subject. {company} is a company's name.",
          message: "{company}’s payment didn’t go through",
          values: { company: company.name },
        }),
      },
      usageJump: {
        line: t({
          description:
            "Email to a company's owner who set no limit. {spent} is an amount of money.",
          message: "It’s at {spent} so far. You can set a limit whenever you want.",
          values: { spent },
        }),
        subject: t({
          description: "Email subject. {company} is a company's name.",
          message: "{company} is using much more AI than last month",
          values: { company: company.name },
        }),
      },
    }[facts.what];

    return {
      action: {
        label: t({
          description: "Button in an email to a company's owner. Opens the company's bill.",
          message: "Open billing",
        }),
        path: getBillingPath(company.address),
      },
      lines: [said.line],
      subject: said.subject,
    };
  },

  dueSoon: async ({ company, facts: { dueOn, titles }, locale }) => {
    const t = await getExtracted({ locale });

    return {
      action: { label: await writeOpen(locale), path: `/c/${company.address}` },
      lines: titles,
      subject: t({
        description:
          "Email subject. {day} is a date, such as Friday, January 15: when something somebody gave them is for.",
        message: "For {day}",
        values: { day: writeDay(dueOn, locale) },
      }),
    };
  },

  given: async ({ company, facts, locale }) => {
    const t = await getExtracted({ locale });
    const { by, dueOn, language, path } = facts;

    const title =
      facts.title ?? new Intl.DisplayNames(locale, { type: "language" }).of(language ?? locale);

    return {
      action: { label: await writeOpen(locale), path: `/c/${company.address}${path}` },
      lines: present([
        by &&
          t({
            description: "Email. {name} is whoever gave somebody a course or something to do.",
            message: "From {name}.",
            values: { name: by },
          }),
        dueOn &&
          t({
            description: "Email. {day} is a date, such as Friday, January 15.",
            message: "It’s for {day}.",
            values: { day: writeDay(dueOn, locale) },
          }),
      ]),
      subject: title ?? company.name,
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

  leadWeek: async ({ company, facts: { waiting }, locale }) => {
    const t = await getExtracted({ locale });

    return {
      action: {
        label: t({
          description: "Button in an email: opens the page of the team somebody leads.",
          message: "See my team",
        }),
        path: `/c/${company.address}/team`,
      },
      lines: waiting.map(({ dueOn, people, title }) =>
        dueOn
          ? t({
              description:
                "A line of an email to whoever leads a team. {title} is a course, {count} is how many people still have it, {day} is a date.",
              message: "{title}: {count, plural, one {# person} other {# people}} to go, for {day}",
              values: { count: people, day: writeDay(dueOn, locale), title },
            })
          : title,
      ),
      subject: t({
        description: "Subject of an email on a Monday to whoever leads a team.",
        message: "Your team this week",
      }),
    };
  },

  nudge: async ({ company, facts: { from, title }, locale }) => {
    const t = await getExtracted({ locale });

    return {
      action: { label: await writeOpen(locale), path: `/c/${company.address}` },
      lines: [],
      subject: t({
        description:
          "Email subject. {name} is whoever leads somebody's team, {title} is the course they write about.",
        message: "{name}: {title}",
        values: { name: from, title },
      }),
    };
  },
};
