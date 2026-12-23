import "server-only";
import { type CurrentUserMistakes } from "@zoonk/core/mistakes/list-current-user-mistakes";
import { type StudyReminderView } from "@zoonk/core/reminders/study-reminder-contract";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { TOWN } from "./demo-exam-lesson";

export type DemoNotebookStory = Extract<CurrentUserMistakes, { status: "ready" }>;

export const DEMO_NOTEBOOK_CLOCK = { now: Date.parse("2026-11-18T18:30:00.000Z"), timeZone: "UTC" };

export async function getReminderStory(time: string): Promise<StudyReminderView> {
  const t = await getExtracted("marketing");

  return {
    email: {
      address: t({
        description:
          "The example learner's email address on a reminders screen on a public page: the name on their example certificate in lowercase Latin letters, first and last name joined by a dot, at example.com.",
        message: "sam.rivera@example.com",
      }),
      on: true,
    },
    push: { on: false, phone: null },
    quiet: false,
    time,
    timeZone: "UTC",
  };
}

/** The same learner's notebook, on what they fixed: the questions they got right on a later try. */
export async function getNotebookStory(): Promise<DemoNotebookStory> {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);
  const number = new Intl.NumberFormat(getFormattingLocale(locale));
  const at = new Date(DEMO_NOTEBOOK_CLOCK.now);

  const skill = {
    id: "00000000-0000-4000-8000-0000000002a1",
    name: t({
      description: "A topic of an example exam's study plan, on a public page.",
      message: "Percent change",
    }),
  };

  const fixed = (id: number, question: string) => ({
    cause: null,
    createdAt: at,
    fixedAt: at,
    id: `00000000-0000-4000-8000-0000000002b${id}`,
    itemId: `00000000-0000-4000-8000-0000000002c${id}`,
    lesson: null,
    practiceAvailable: false,
    skill,
    snapshot: { answer: null, question },
    status: "fixed" as const,
  });

  return {
    availability: { ready: 0, resume: false },
    counts: {
      byCause: { gap: 0, guess: 0, misread: 0, time: 0, trap: 0, unsorted: 0 },
      fixed: 3,
      open: 0,
      unavailable: 0,
    },
    hasMore: false,
    mistakes: [
      fixed(
        1,
        // The lesson's own question, in the same words wherever it shows.
        t({
          description:
            "An example exam question on a public page, in a short lesson a visitor can try.",
          message: "A town grows from {from} to {to} people. By what percent did it grow?",
          values: { from: number.format(TOWN.before), to: number.format(TOWN.after) },
        }),
      ),
      fixed(
        2,
        t({
          description: "An example exam question that a learner later got right, on a public page.",
          message: "A price goes up 10%, then down 10%. Where does it end?",
        }),
      ),
      fixed(
        3,
        t({
          description: "An example exam question that a learner later got right, on a public page.",
          message: "A jacket costs 80 after a 20% discount. What did it cost before?",
        }),
      ),
    ],
    rules: [],
    status: "ready",
    trueFalseLabels: "trueFalse",
  };
}
