import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { Scene, back } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { HeroGoal } from "../hero-goal";
import { Cast, Piece } from "../poster-art";
import { Clock } from "./drawings";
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
    hero: (
      <SplitHero
        scene={
          <Scene height={860} phone={520}>
            <Clock at={[120, 40, 570, 0]} phone={[45, 6, 300, 0]} />
            <Piece
              eager
              alt={t(
                "Email reminders turned on, every day at 7:00 PM, with a button to change the time.",
              )}
              at={[0, 560, 450, -4]}
              layer={3}
              name="reminders"
              phone={[10, 262, 268, -4]}
            />
            <Cast
              eager
              at={[440, 470, 290, 6]}
              layer={4}
              name="zu-sleepy"
              phone={[258, 290, 140, 6]}
            />
          </Scene>
        }
        title={t.rich({
          description:
            "The Study reminders page's headline: a reminder to study at the time the visitor picks. <em> marks the part on its own line.",
          message: "A nudge <em>at your time.</em>",
          values: { em },
        })}
        tone="sky"
      >
        <HeroGoal example={goals["exam-prep"]} />
      </SplitHero>
    ),
    ideas: [
      {
        headline: t.rich({
          description:
            "On the Study reminders page: the reminder email opens the next lesson. <em> marks the part on its own line.",
          message: "Straight back <em>to your lesson.</em>",
          values: { em },
        }),
        id: "email",
        lead: t(
          "The email opens the lesson you’re on. On a day you’ve already studied, it doesn’t come.",
        ),
        scene: (
          <Scene height={820} phone={540}>
            <Piece
              alt={t("Today’s lessons in a study plan, the next one ready to open.")}
              at={[10, 110, 440, 3]}
              name="planSchool"
              phone={[14, 30, 312, 2]}
            />
            <Cast at={[440, 430, 260, 7]} layer={4} name="zu-cheer" phone={[246, 410, 140, 7]} />
          </Scene>
        ),
        tone: "peach",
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
          "Yes, with the Zoonk app for iPhone or Android. Without the app, reminders come by email.",
        ),
        id: "phone",
        more: "download",
        question: t("Do you send notifications to my phone?"),
      },
      freeQuestion,
    ],
    related: ["study-plan", "spaced-review", "short-lessons", "personal-tutor"],
    statement: t.rich({
      description:
        "The Study reminders page's problem, then what a reminder does. <back> marks the first sentence, drawn lighter.",
      message:
        "<back>The day fills up, and studying slips away.</back> A reminder at your time brings you back.",
      values: { back },
    }),
    title: t("Study reminders: an email at the time you pick | Zoonk"),
  };
}
