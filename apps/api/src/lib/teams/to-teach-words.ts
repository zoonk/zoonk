import { getExtracted } from "next-intl/server";
import { type MessageWords, type Written, writeDay } from "./message-parts";

const NAMED = 5;

/** To whoever leads these people, or runs the company: it's theirs to teach, so nobody else is reminded. */
export async function writeToTeach({
  company,
  facts: { dueOn, names, path, title },
  locale,
}: Written<"toTeach">): Promise<MessageWords> {
  const t = await getExtracted({ locale });
  // One more takes the room of the words that would count it.
  const shown = names.length > NAMED + 1 ? NAMED : names.length;
  const more = names.length - shown;

  const people = [
    ...names.slice(0, shown),
    ...(more > 0
      ? [
          t({
            description:
              "[more-people] Ends a list of names in an email, such as “Ana, Bo and 3 more”.",
            id: "morePeople",
            message: "{count, number} more",
            values: { count: more },
          }),
        ]
      : []),
  ];

  return {
    action: {
      label: t({
        description:
          "Button in an email: opens the page where somebody records a training they taught in a room, with who was there.",
        message: "Record the class",
      }),
      path: `/c/${company.address}${path}`,
    },
    lines: [new Intl.ListFormat(locale, { type: "conjunction" }).format(people)],
    subject: t({
      description:
        "Email subject, to whoever leads a team. {title} is a training that only a person can teach, and {day} a date, such as Friday, June 26: the day its people need it by.",
      message: "Teach “{title}” by {day}",
      values: { day: writeDay(dueOn, locale), title },
    }),
  };
}
