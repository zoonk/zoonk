import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { ExampleSwitch } from "../example-switch";
import { getSolutionNames } from "../marketing-names";
import { GOAL_FORM_ID, type MarketingPageContent } from "../marketing-page";
import { HERO_SWITCH_STAGE_CLASS, PhoneScreens, SceneBlock } from "../marketing-stage";
import { getFreeQuestion } from "./shared-questions";

const EXAMPLES = [
  { screen: "plan-exam-0", slug: "exam-prep" },
  { screen: "plan-language-learning", slug: "language-learning" },
  { screen: "plan-career-change", slug: "career-change" },
] as const;

export async function getStudyPlanPage(): Promise<MarketingPageContent> {
  const [t, goals, names, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getSolutionNames(),
    getFreeQuestion(),
  ]);

  const planAlt = (goal: string) =>
    t({
      description:
        "Describes a picture of the app for screen readers: a study plan's next lessons.",
      message:
        "A study plan to {goal}: one lesson done, the next one ready, and a practice after them.",
      values: { goal },
    });

  const slides = EXAMPLES.map((example, index) => (
    <SceneBlock
      key={example.slug}
      scene={{
        art: (
          <PhoneScreens
            priority={index === 0}
            screens={[{ alt: planAlt(goals[example.slug]), screen: example.screen }]}
          />
        ),
        caption: names[example.slug].name,
      }}
      slug="study-plan"
      stageClassName={HERO_SWITCH_STAGE_CLASS}
    />
  ));

  return {
    art: null,
    beats: [
      {
        art: (
          <PhoneScreens
            screens={[
              {
                alt: t(
                  "A short lesson's question on percent change, with three answers to choose from.",
                ),
                screen: "exam-question",
              },
              {
                alt: t({
                  description:
                    "Describes a picture of the app for screen readers: the end of a lesson.",
                  message: "A finished lesson: Brain Power earned and the minutes it took.",
                }),
                screen: "lesson-done",
              },
            ]}
          />
        ),
        body: t("Each lesson takes a few minutes, and the next one is ready when you finish."),
        caption: t({
          description: "What an example shows: a lesson and its end.",
          message: "A lesson, start to finish",
        }),
        headline: t("Finish one, and the next is ready."),
      },
    ],
    description: t(
      "Tell Zoonk your goal. It builds a study plan that puts everything in order and gives you a few short lessons at a time, with reviews built in. Start free.",
    ),
    example: goals["exam-prep"],
    hero: (
      <ExampleSwitch
        examples={EXAMPLES.map((example) => ({
          id: example.slug,
          label: names[example.slug].name,
          words: goals[example.slug],
        }))}
        formId={GOAL_FORM_ID}
        label={t({
          description: "Before an example goal on a chip that writes it into the goal box.",
          message: "Try:",
        })}
        slides={slides}
      />
    ),
    questions: [
      {
        answer: t(
          "You pick up at the same lesson. Nothing piles up while you're away, and a short review brings back what you'd started to forget.",
        ),
        id: "time-away",
        question: t("What if I don't study for a while?"),
      },
      {
        answer: t(
          "As much as you like. Each lesson takes a few minutes, and one is enough for a day.",
        ),
        id: "time",
        question: t("How much do I have to study?"),
      },
      freeQuestion,
    ],
    related: ["short-lessons", "skip-what-you-know", "study-reminders"],
    title: t("Study plan: a few lessons at a time, as often as you like | Zoonk"),
  };
}
