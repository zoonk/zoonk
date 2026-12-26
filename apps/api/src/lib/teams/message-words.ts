import { type TeamsMessageKind } from "@zoonk/core/teams/messages/message-facts";
import { getBillingPath } from "@zoonk/core/teams/money/billing-paths";
import { getExtracted } from "next-intl/server";
import { writeBill } from "./bill-words";
import { writeCeiling } from "./ceiling-words";
import { type MessageWords, type Written, openAt, present, writeDay } from "./message-parts";
import { writeBuddy, writeFirstMonth, writeNewPeople } from "./month-words";
import { writeNowOwns } from "./now-owns-words";
import { writeAnswer, writeQuestion } from "./question-words";
import { writeShown } from "./shown-words";
import { writeAnswered, writeWrong } from "./wrong-words";

type Writers = {
  [Kind in TeamsMessageKind]: (message: Written<Kind>) => Promise<MessageWords>;
};

function firstName(name: string): string {
  return name.trim().split(/\s+/u)[0] ?? name;
}

export const MESSAGE_WRITERS: Writers = {
  answer: writeAnswer,

  approved: async ({ company, facts: { by }, locale }) => {
    const t = await getExtracted({ locale });

    return {
      action: {
        label: t({
          description: "Button in an email: opens the company's page.",
          message: "Open it",
        }),
        path: `/c/${company.address}/first`,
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

  askedToPay: async ({ company, facts: { from }, locale }) => {
    const t = await getExtracted({ locale });

    return {
      action: {
        label: t({
          description: "Button in an email to a company's owner. Opens the page to add a card.",
          message: "Add a card",
        }),
        path: getBillingPath(company.address),
      },
      lines: [
        t({
          description: "Email to a company's owner. {company} is a company's name.",
          message: "Add a card to bring the team in at {company}.",
          values: { company: company.name },
        }),
      ],
      subject: from
        ? t({
            description: "Email subject. {name} runs training at the company of whoever gets it.",
            message: "{name} wants to bring your team in",
            values: { name: from },
          })
        : t("Bring your team in"),
    };
  },

  bill: writeBill,

  buddy: writeBuddy,

  ceiling: writeCeiling,

  dueSoon: async ({ company, facts: { dueOn, titles }, locale }) => {
    const t = await getExtracted({ locale });

    return {
      action: await openAt({ company, locale }),
      lines: titles,
      subject: t({
        description:
          "Email subject. {day} is a date, such as Friday, January 15: when something somebody gave them is for.",
        message: "For {day}",
        values: { day: writeDay(dueOn, locale) },
      }),
    };
  },

  firstMonth: writeFirstMonth,

  given: async ({ company, facts, locale }) => {
    const t = await getExtracted({ locale });
    const { by, dueOn, language, path } = facts;

    const title =
      facts.title ?? new Intl.DisplayNames(locale, { type: "language" }).of(language ?? locale);

    return {
      action: await openAt({ company, locale, path }),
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

  newPeople: writeNewPeople,

  notice: async ({ company, facts: { hasReadBefore }, locale }) => {
    const t = await getExtracted({ locale });

    return {
      action: {
        label: t({
          description:
            "[navigation-action] Button in an email: opens the page about what the company sees of somebody.",
          message: "Read it",
        }),
        path: `/c/${company.address}/what-they-see`,
      },
      lines: [
        t({
          description: "Email about what a company sees of somebody who learns there.",
          message: "They see when you start and finish. Never what you got wrong.",
        }),
      ],
      subject: hasReadBefore
        ? t({
            description: "Email subject. {company} is a company's name.",
            message: "What {company} sees about you changed",
            values: { company: company.name },
          })
        : t({
            description: "Email subject. {company} is a company's name.",
            message: "What {company} sees about you",
            values: { company: company.name },
          }),
    };
  },

  nowOwns: writeNowOwns,

  nudge: async ({ company, facts: { from, path, title }, locale }) => {
    const t = await getExtracted({ locale });

    return {
      action: await openAt({ company, locale, path }),
      lines: [],
      subject:
        title === null
          ? t({
              description: "Email subject. {name} is somebody at the reader's company who wrote.",
              message: "{name} wrote to you",
              values: { name: from },
            })
          : t({
              description:
                "Email subject. {name} is whoever leads somebody's team, {title} is the course they write about.",
              message: "{name}: {title}",
              values: { name: from, title },
            }),
    };
  },

  question: writeQuestion,

  shown: writeShown,

  shownAnswer: writeAnswered,

  stillRight: async ({ company, facts: { path, title }, locale }) => {
    const t = await getExtracted({ locale });

    return {
      action: await openAt({ company, locale, path }),
      lines: [
        t({
          description:
            "Email to whoever keeps a course right at a company, every six months. The button opens the course.",
          message: "You keep it right, and it’s been six months since anybody checked.",
        }),
      ],
      subject: t({
        description:
          "Email subject. {title} is a course, and whoever keeps it right is asked if what it teaches is still true.",
        message: "Is {title} still right?",
        values: { title },
      }),
    };
  },

  wrong: writeWrong,

  wrongAnswer: ({ facts, ...message }) =>
    writeAnswered({ ...message, facts: { ...facts, path: "" } }),
};
