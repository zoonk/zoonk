import "server-only";
import { type PlayableStepImage } from "@zoonk/core/lesson-player/playable-lesson";
import { type LessonScreenSuggestion } from "@zoonk/core/lesson-questions/contract";
import { type ActivityReadings } from "@zoonk/core/library/activities/activity-readings";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type ShownTurn } from "@zoonk/player/preview/place-at-turn";
import { type ReplyConversation } from "@zoonk/player/preview/preview-replies";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";

export type DemoQuestion = {
  feedback: [string, string, string];
  options: [string, string, string];
  question: string;
};

/** A practice that opens on its result, with what the learner made. */
export type DemoReadings = Extract<ActivityReadings, { kind: "shortWriting" | "sketch" | "speak" }>;

/** A lesson screen of the real player, written as the lesson's content: a question or a page. */
export type DemoStep =
  | {
      kind: "activity";
      content: { [field: string]: unknown; template: string };
      optionPictures?: Record<string, PlayableStepImage>;
      readings?: DemoReadings;
    }
  | { kind: "check"; question: DemoQuestion }
  | { kind: "explanation"; content: object; image?: PlayableStepImage }
  | { kind: "reply"; conversation: ReplyConversation; turn: number }
  | { kind: "workedExample"; content: object };

/** What the buddy beside the lesson answers to each question it suggests. */
export type DemoTutorAnswers = Record<LessonScreenSuggestion, string>;

/**
 * `playedNotes`: what a guitar in the room plays once the lesson listens, as MIDI numbers.
 * `presses`: how many times a still presses Enter first, such as to show a worked example's steps.
 * `targetLanguage`: the language a language lesson teaches.
 * `turn`: the practice's turn it opens on, `solved` with the whole tool's right answer in place.
 */
export type DemoLessonStory = {
  playedNotes?: readonly number[];
  presses?: number;
  steps: readonly DemoStep[];
  targetLanguage?: string;
  title: string;
  tutor: DemoTutorAnswers;
  turn?: Omit<ShownTurn, "answer"> & { solved?: boolean };
};

export function toCheckSteps(questions: readonly DemoQuestion[]): DemoStep[] {
  return questions.map((question) => ({ kind: "check", question }));
}

/** The example question's numbers: a town of 40,000 that grows by 10,000, then shrinks back. */
export const TOWN = { after: 50_000, before: 40_000, change: 10_000 };

const SHARES = {
  changeInPeople: 0.1,
  drop: -0.2,
  dropFromWrongStart: -0.25,
  growth: 0.25,
  growthFromWrongStart: 0.2,
  left: 0.99,
  step: 0.1,
};

/** A ticket's price before and after it goes up, for the buddy's other example. */
const TICKET = { after: 100, before: 80 };

/** The buddy's answers beside a lesson on percent change. */
export async function getPercentTutor(): Promise<DemoTutorAnswers> {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);
  const number = new Intl.NumberFormat(getFormattingLocale(locale));
  const percent = new Intl.NumberFormat(getFormattingLocale(locale), { style: "percent" });
  const change = TICKET.after - TICKET.before;

  return {
    deeper: t({
      description:
        "An example answer from the study buddy beside an example lesson on a public page. Markdown is allowed.",
      message:
        "A percent change always compares with **where it started**. That’s why going up {step} and then down {step} leaves you below the start: the drop is taken from the bigger number.",
      values: { step: percent.format(SHARES.step) },
    }),
    example: t({
      description:
        "An example answer from the study buddy beside an example lesson on a public page. Markdown is allowed.",
      message:
        "A ticket costs {before} and goes up to {after}. The change is {change}, and it started at {before}: {change} ÷ {before} = {share}. The price rose **{percent}**.",
      values: {
        after: number.format(TICKET.after),
        before: number.format(TICKET.before),
        change: number.format(change),
        percent: percent.format(change / TICKET.before),
        share: number.format(change / TICKET.before),
      },
    }),
    simpler: t({
      description:
        "An example answer from the study buddy beside an example lesson on a public page. Markdown is allowed.",
      message:
        "A percent change asks how big the change is **next to where you started**. Take the change, divide it by the starting number, and write it as a percent.",
    }),
  };
}

/** The questions an exam prep page lets a visitor try: percent change, which every country's exams ask. */
export async function getExamLesson(review?: "price" | "growth"): Promise<DemoLessonStory> {
  const [t, locale, tutor] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getPercentTutor(),
  ]);

  const number = new Intl.NumberFormat(getFormattingLocale(locale));
  const percent = new Intl.NumberFormat(getFormattingLocale(locale), { style: "percent" });

  const signed = new Intl.NumberFormat(getFormattingLocale(locale), {
    signDisplay: "exceptZero",
    style: "percent",
  });

  const from = number.format(TOWN.before);
  const to = number.format(TOWN.after);

  const questions = {
    growth: {
      feedback: [
        t({
          description:
            "An example exam question on a public page, in a short lesson a visitor can try.",
          message: "Right: the change, {change}, divided by where it started, {from}.",
          values: { change: number.format(TOWN.change), from },
        }),
        t({
          description:
            "An example exam question on a public page, in a short lesson a visitor can try.",
          message: "That divides by the new value, {to}. Divide by where it started.",
          values: { to },
        }),
        t({
          description:
            "An example exam question on a public page, in a short lesson a visitor can try.",
          message: "That’s the change in people. A percent compares it with where it started.",
        }),
      ],
      options: [
        percent.format(SHARES.growth),
        percent.format(SHARES.growthFromWrongStart),
        percent.format(SHARES.changeInPeople),
      ],
      question: t({
        description:
          "An example exam question on a public page, in a short lesson a visitor can try.",
        message: "A town grows from {from} to {to} people. By what percent did it grow?",
        values: { from, to },
      }),
    },
    loss: {
      feedback: [
        t({
          description:
            "An example exam question on a public page, in a short lesson a visitor can try.",
          message: "Right: a drop of {change} out of {to}.",
          values: { change: number.format(TOWN.change), to },
        }),
        t({
          description:
            "An example exam question on a public page, in a short lesson a visitor can try.",
          message: "That divides by {from}. This time the start is {to}.",
          values: { from, to },
        }),
        t({
          description:
            "An example exam question on a public page, in a short lesson a visitor can try.",
          message: "It’s back where it began, but this change starts from {to}.",
          values: { to },
        }),
      ],
      options: [
        signed.format(SHARES.drop),
        signed.format(SHARES.dropFromWrongStart),
        signed.format(0),
      ],
      question: t({
        description:
          "An example exam question on a public page, in a short lesson a visitor can try.",
        message: "A year later it shrinks from {to} back to {from}. What’s the percent change?",
        values: { from, to },
      }),
    },
    price: {
      feedback: [
        t({
          description:
            "An example exam question on a public page, in a short lesson a visitor can try.",
          message: "Right: {up} then {down} leaves {left} of the start.",
          values: {
            down: signed.format(-SHARES.step),
            left: percent.format(SHARES.left),
            up: signed.format(SHARES.step),
          },
        }),
        t({
          description:
            "An example exam question on a public page, in a short lesson a visitor can try.",
          message: "The drop is taken from the higher price, so it takes away more.",
        }),
        t({
          description:
            "An example exam question on a public page, in a short lesson a visitor can try.",
          message: "The rise and the drop are the same percent, and the drop starts from more.",
        }),
      ],
      options: [
        t({
          description:
            "An example exam question on a public page, in a short lesson a visitor can try.",
          message: "Below where it started",
        }),
        t({
          description:
            "An example exam question on a public page, in a short lesson a visitor can try.",
          message: "Where it started",
        }),
        t({
          description:
            "An example exam question on a public page, in a short lesson a visitor can try.",
          message: "Above where it started",
        }),
      ],
      question: t({
        description:
          "An example exam question on a public page, in a short lesson a visitor can try.",
        message: "A price goes up {up}, then down {down}. Where does it end?",
        values: { down: percent.format(SHARES.step), up: percent.format(SHARES.step) },
      }),
    },
  } satisfies Record<string, DemoQuestion>;

  return {
    steps: toCheckSteps(
      review ? [questions[review]] : [questions.growth, questions.loss, questions.price],
    ),
    title: review
      ? t({
          description:
            "[noun] The title of a review session in an example study plan on a public page.",
          id: "exampleReviewTitle",
          message: "Review",
        })
      : t({
          description: "An example lesson's title on a public page.",
          message: "Percent change",
        }),
    tutor,
  };
}
