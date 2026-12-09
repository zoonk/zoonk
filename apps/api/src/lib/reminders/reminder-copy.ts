import { type ReminderMessage } from "@zoonk/core/reminders/reminder-message";
import { getExtracted } from "next-intl/server";

export type ReminderText = { body: string; title: string };

type NextStop = ReminderMessage["next"];
type ExamFacts = { days: number; goal: string };

/** The variant the message's rotation picks, so the wording changes from day to day. */
function pick<Variant>(variants: readonly [Variant, ...Variant[]], index: number): Variant {
  return variants[index % variants.length] ?? variants[0];
}

export async function loadReminderWords(locale: string) {
  const t = await getExtracted({ locale });

  const kindNames: Record<NextStop["kind"], string> = {
    call: t({
      description: "[noun] A language goal's conversation call, named in a reminder.",
      message: "Call",
    }),
    essay: t({ description: "[noun] A writing task, named in a reminder.", message: "Writing" }),
    lesson: t({ description: "[noun] A lesson, named in a reminder.", message: "Lesson" }),
    mock: t({
      description: "[noun] A practice exam in the real exam's format, named in a reminder.",
      message: "Mock exam",
    }),
    practice: t({
      description: "[noun] A few questions on the lessons just studied, named in a reminder.",
      message: "Practice",
    }),
    review: t({
      description: "[noun] Questions on what the learner studied before, named in a reminder.",
      message: "Review",
    }),
    test: t({
      description: "[noun] A test with questions on every topic, named in a reminder.",
      message: "Test on every topic",
    }),
    trickster: t({
      description: "A short game against the Trickster, a character, named in a reminder.",
      message: "The Trickster",
    }),
  };

  const examReady = ({ days, goal }: ExamFacts) =>
    t({
      description:
        "A study reminder in the last days before the learner's exam. {goal} is the exam's short name, such as “ENEM”.",
      message:
        "{days, plural, =0 {{goal} is today.} one {{goal} is tomorrow.} other {{goal} is in # days.}} Your next step of prep is ready.",
      values: { days, goal },
    });

  return {
    continued: {
      bodies: [
        (goal: string) => t("It picks up where you left off in your {goal} plan.", { goal }),
        (goal: string) =>
          t("You've started it. Your {goal} plan is right where you left it.", { goal }),
        (goal: string) => t("Carry on in your {goal} plan whenever you like.", { goal }),
      ],
      titles: [
        (next: string) => t("Pick up where you left off: {next}", { next }),
        (next: string) => t("Back to it: {next}", { next }),
        (next: string) => t("Ready to continue: {next}", { next }),
      ],
    },
    email: {
      open: t("Open Zoonk"),
      settings: t("Change reminder settings"),
      unsubscribe: t("Turn off email reminders"),
      why: t("You get this because you turned on study reminders in Zoonk."),
    },
    exam: {
      bodies: [
        ({ days, goal, minutes }: ExamFacts & { minutes: number }) =>
          t({
            description:
              "A study reminder in the last days before the learner's exam. {goal} is the exam's short name, such as “ENEM”.",
            message:
              "{days, plural, =0 {{goal} is today.} one {{goal} is tomorrow.} other {{goal} is in # days.}} This step takes about {minutes, plural, one {# minute} other {# minutes}}.",
            values: { days, goal, minutes },
          }),
        ({ days, goal, minutes }: ExamFacts & { minutes: number }) =>
          t({
            description:
              "A study reminder in the last days before the learner's exam. {goal} is the exam's short name, such as “ENEM”.",
            message:
              "{days, plural, =0 {{goal} is today.} one {{goal} is tomorrow.} other {# days to {goal}.}} About {minutes, plural, one {# minute} other {# minutes}} of prep, ready when you are.",
            values: { days, goal, minutes },
          }),
        examReady,
      ],
      ready: examReady,
    },
    kindNames,
    next: {
      bodies: [
        ({ goal, minutes }: { goal: string; minutes: number }) =>
          t("About {minutes, plural, one {# minute} other {# minutes}} in your {goal} plan.", {
            goal,
            minutes,
          }),
        ({ goal, minutes }: { goal: string; minutes: number }) =>
          t(
            "{minutes, plural, one {# minute} other {# minutes}} is all it takes to move your {goal} plan forward.",
            { goal, minutes },
          ),
        ({ goal, minutes }: { goal: string; minutes: number }) =>
          t(
            "The next step in your {goal} plan, about {minutes, plural, one {# minute} other {# minutes}}.",
            { goal, minutes },
          ),
      ],
      ready: (goal: string) => t("The next step in your {goal} plan.", { goal }),
      titles: [
        (next: string) => t("Next up: {next}", { next }),
        (next: string) => t("Ready when you are: {next}", { next }),
        (next: string) => t("Your next step: {next}", { next }),
      ],
    },
  } as const;
}

export type ReminderWords = Awaited<ReturnType<typeof loadReminderWords>>;

/** What the next stop is called: a lesson's or a mock's own title, or its kind's name. */
function nameNext({ next, words }: { next: NextStop; words: ReminderWords }): string {
  return next.title ?? words.kindNames[next.kind];
}

function writeBody({ message, words }: { message: ReminderMessage; words: ReminderWords }) {
  const { bodyVariant, daysToExam, goalTitle: goal, next, situation } = message;
  const { minutes } = next;

  if (situation === "continue") {
    return pick(words.continued.bodies, bodyVariant)(goal);
  }

  if (situation === "exam" && daysToExam !== null) {
    const exam = { days: daysToExam, goal };

    return minutes
      ? pick(words.exam.bodies, bodyVariant)({ ...exam, minutes })
      : words.exam.ready(exam);
  }

  return minutes ? pick(words.next.bodies, bodyVariant)({ goal, minutes }) : words.next.ready(goal);
}

/**
 * An invitation that names the next stop in its title and the goal in its body. Other goals add no
 * words: the body already says which goal this is, and the rest wait in the app.
 */
export function writeReminderText({
  message,
  words,
}: {
  message: ReminderMessage;
  words: ReminderWords;
}): ReminderText {
  const titles = message.situation === "continue" ? words.continued.titles : words.next.titles;

  return {
    body: writeBody({ message, words }),
    title: pick(titles, message.titleVariant)(nameNext({ next: message.next, words })),
  };
}
