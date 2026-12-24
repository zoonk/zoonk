import { getExtracted } from "next-intl/server";
import { type MessageWords, type Written, present, writeDay, writeOpen } from "./message-parts";

export async function writeQuestion({
  company,
  facts: { answerBy, from, question, title },
  locale,
}: Written<"question">): Promise<MessageWords> {
  const t = await getExtracted({ locale });

  return {
    action: {
      label: t({
        description:
          "[reply-button] Button in an email: opens a question a colleague asked, to answer it.",
        id: "answerAColleague",
        message: "Answer",
      }),
      path: `/c/${company.address}/questions`,
    },
    lines: present([
      question,
      answerBy &&
        t({
          description:
            "Email to somebody a colleague asked a question. “They” is that colleague. {day} is a date, such as January 8.",
          message: "They expect your answer by {day}.",
          values: { day: writeDay(answerBy, locale) },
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
}

export async function writeAnswer({
  company,
  facts: { answer, by, question, title },
  locale,
}: Written<"answer">): Promise<MessageWords> {
  const t = await getExtracted({ locale });

  return {
    action: { label: await writeOpen(locale), path: `/c/${company.address}` },
    lines: [
      t({
        description: "Email. Shows back the question somebody asked about a course.",
        message: "You asked: {question}",
        values: { question },
      }),
      answer ??
        t({
          description:
            "Email to somebody whose question about a course nobody answered, since who they asked doesn't work there anymore.",
          message: "They left before answering. Open the course to ask somebody else.",
        }),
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
}
