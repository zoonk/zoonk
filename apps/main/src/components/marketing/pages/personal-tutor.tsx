import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { ExampleSwitch } from "../example-switch";
import { GOAL_FORM_ID, type MarketingPageContent } from "../marketing-page";
import { HERO_SWITCH_STAGE_CLASS, PhoneScreens, SceneBlock } from "../marketing-stage";
import { getFreeQuestion } from "./shared-questions";

export async function getPersonalTutorPage(): Promise<MarketingPageContent> {
  const [t, goals, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getFreeQuestion(),
  ]);

  const caption = t({
    description: "What an example shows: a question to the study buddy about a lesson on percents.",
    message: "A question about percent change",
  });

  const examples = [
    {
      alt: t({
        description:
          "Describes a picture of the app for screen readers: a conversation with the study buddy.",
        message:
          "A learner asks why a percent change divides by where it started, and the buddy explains.",
      }),
      id: "why",
      label: t({
        description: "A chip that shows an example question to the study buddy.",
        message: "Why does it work?",
      }),
      screen: "tutor-why",
    },
    {
      alt: t({
        description:
          "Describes a picture of the app for screen readers: a conversation with the study buddy.",
        message:
          "A learner asks for another example, and the buddy gives one with a class of students.",
      }),
      id: "another",
      label: t({
        description: "A chip that shows an example question to the study buddy.",
        message: "Another example",
      }),
      screen: "tutor-another",
    },
  ] as const;

  return {
    art: null,
    beats: [
      {
        art: (
          <PhoneScreens
            screens={[
              {
                alt: t({
                  description:
                    "Describes a picture of the app for screen readers: the buddy suggests a plan change.",
                  message:
                    "The buddy offers to give percentages more room in the plan, with buttons to accept or not.",
                }),
                screen: "tutor-practice",
              },
            ]}
          />
        ),
        body: t("Ask for more practice on something, and it offers the change for you to accept."),
        caption: t({
          description: "What an example shows: the buddy offering to change a study plan.",
          message: "A plan change, offered",
        }),
        headline: t("It can change your plan, when you ask."),
      },
      {
        art: (
          <PhoneScreens
            screens={[
              {
                alt: t({
                  description:
                    "Describes a picture of the app for screen readers: what the buddy remembers.",
                  message:
                    "What the buddy remembers about a learner, by topic, each with a menu to change it.",
                }),
                screen: "tutor-memory",
              },
            ]}
          />
        ),
        body: t("See what it remembers about you, change any of it, or turn memory off."),
        caption: t({
          description: "What an example shows: what the study buddy remembers about a learner.",
          message: "What it remembers",
        }),
        headline: t("It remembers what helps you."),
      },
    ],
    description: t(
      "Ask Zoonk's personal tutor about the exercise you're on, any time. It answers from your lesson and your plan, and remembers what helps you. Start free.",
    ),
    example: goals["exam-prep"],
    hero: (
      <ExampleSwitch
        examples={examples.map(({ id, label }) => ({ id, label }))}
        formId={GOAL_FORM_ID}
        label={t({
          description: "Before chips that each show an example question to the study buddy.",
          message: "Ask:",
        })}
        slides={examples.map((example, index) => (
          <SceneBlock
            key={example.id}
            scene={{
              art: (
                <PhoneScreens
                  priority={index === 0}
                  screens={[{ alt: example.alt, screen: example.screen }]}
                />
              ),
              caption,
            }}
            slug="personal-tutor"
            stageClassName={HERO_SWITCH_STAGE_CLASS}
          />
        ))}
      />
    ),
    questions: [
      {
        answer: t(
          "No. It's AI, answering from your lesson, your answer and your plan. AI can make mistakes. See one? Tell us and we'll look into it.",
        ),
        id: "person",
        question: t("Is it a real person?"),
      },
      {
        answer: t("Yes. You see what it remembers, undo any of it, or turn memory off."),
        id: "memory",
        question: t("Can I take back what it remembers?"),
      },
      freeQuestion,
    ],
    related: ["mistake-review", "short-lessons", "mind-maps"],
    title: t("Personal tutor: ask about the exercise you're on | Zoonk"),
  };
}
