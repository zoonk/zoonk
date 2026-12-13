import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { IdeaPlate, Stage } from "../feature-stage";
import { b } from "../feature-words";
import { em } from "../index-hero";
import { Plate } from "../site-pieces";
import { getFreeQuestion } from "./shared-questions";

export async function getStudyRemindersPage(): Promise<FeaturePageContent> {
  const [t, goals, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getFreeQuestion(),
  ]);

  return {
    closing: goals["language-learning"],
    description: t(
      "Pick a time and Zoonk reminds you to study, with your next lesson ready to open. Start free.",
    ),
    example: goals["exam-prep"],
    headline: t.rich({
      description:
        "The Study reminders page's headline: a reminder to study at the time the visitor picks. <em> marks the highlighted word.",
      message: "A nudge at <em>your</em> time.",
      values: { em },
    }),
    hero: (
      <>
        <i aria-hidden="true" className="st-drop" />
        <Stage
          notes={[
            { at: 0.66, side: "left", text: t("The time you pick") },
            { at: 0.14, side: "right", text: t("On or off in one tap") },
          ]}
          solo
        >
          <Plate
            alt={t(
              "Email reminders turned on, every day at 7:00 PM, with a button to change the time.",
            )}
            name="remindersHero"
          />
        </Stage>
      </>
    ),
    ideas: [
      {
        headline: t("Straight back to your lesson."),
        label: t({
          description: "The word beside an idea's number: the reminder email itself.",
          message: "One email",
        }),
        lead: t(
          "The email opens the lesson you're on. On a day you've already studied, it doesn't come.",
        ),
        scene: (
          <IdeaPlate
            alt={t("Today's lessons in a study plan, the next one ready to open.")}
            name="remindersToday"
          />
        ),
      },
    ],
    mood: "happy",
    questions: [
      {
        answer: t("At the time you pick. Change it or turn them off whenever you like."),
        id: "when",
        question: t("When do reminders come?"),
      },
      {
        answer: t(
          "By email for now. The iPhone and Android apps, coming soon, will bring notifications.",
        ),
        id: "phone",
        question: t("Do you send notifications to my phone?"),
      },
      freeQuestion,
    ],
    related: ["study-plan", "spaced-review", "short-lessons"],
    statement: t.rich({
      description:
        "The Study reminders page's statement: the pain, then what a reminder does. <b> marks the two sentences drawn in full ink; the middle one is lighter.",
      message:
        "<b>The day fills up, and studying slips away.</b> It isn't that you stopped wanting to learn. <b>A reminder at your time brings you back.</b>",
      values: { b },
    }),
    title: t("Study reminders: an email at the time you pick | Zoonk"),
  };
}
