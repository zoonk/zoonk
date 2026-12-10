import { getWritingStory } from "@/components/demo/demo-writing-story";
import { getAppLocale } from "@/i18n/locale";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExampleExam } from "@/lib/public/examples/exams";
import { getExtracted } from "next-intl/server";
import { ExampleSwitch } from "../example-switch";
import { GOAL_FORM_ID, type MarketingPageContent } from "../marketing-page";
import { PhoneScreens, SceneBlock } from "../marketing-stage";
import { getFreeQuestion } from "./shared-questions";

const CRITERION_SCREENS = {
  arguments: "writing-arguments",
  language: "writing-language",
  structure: "writing-structure",
} as const;

function isCriterion(id: string): id is keyof typeof CRITERION_SCREENS {
  return Object.hasOwn(CRITERION_SCREENS, id);
}

export async function getWritingFeedbackPage(): Promise<MarketingPageContent> {
  const [t, locale, goals, writing, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getExampleGoals(),
    getWritingStory(),
    getFreeQuestion(),
  ]);

  const exam = getExampleExam({ firstGoal: goals["exam-prep"], locale, part: "essay" });
  // The hero already shows the next step's comment, so this section opens on another criterion's.
  const focus = writing.grade.nextStep?.criterionId;

  const cards = writing.cards
    .filter((card) => isCriterion(card.id))
    .toSorted((first, second) => Number(first.id === focus) - Number(second.id === focus));

  const criterionAlt = (name: string) =>
    t({
      description:
        "Describes a picture of the app for screen readers: the comment on one criterion of an essay.",
      message: "The comment on {criterion}: the passage it's about and what would make it better.",
      values: { criterion: name },
    });

  return {
    art: (
      <PhoneScreens
        priority
        screens={[
          {
            alt: t({
              description: "Describes a picture of the app for screen readers: an essay's result.",
              message:
                "An essay's result: what improved since the last version, the next step and a level for each criterion.",
            }),
            screen: "writing-result",
          },
        ]}
      />
    ),
    beats: [
      {
        art: null,
        body: t("Each comment quotes your own sentence and shows a way to write it better."),
        headline: t("Your own sentences, and how to improve them."),
        stage: (
          <ExampleSwitch
            examples={cards.map((card) => ({ id: card.id, label: card.name }))}
            formId={GOAL_FORM_ID}
            label={t({
              description:
                "Before chips that each show the comment on one criterion of an example essay.",
              message: "See:",
            })}
            slides={cards.map((card) => (
              <SceneBlock
                key={card.id}
                scene={{
                  art: (
                    <PhoneScreens
                      screens={[
                        {
                          alt: criterionAlt(card.name),
                          screen: isCriterion(card.id) ? CRITERION_SCREENS[card.id] : card.id,
                        },
                      ]}
                    />
                  ),
                  caption: card.name,
                }}
                slug="writing-feedback"
                stageClassName="h-[24rem] sm:h-[28rem]"
              />
            ))}
          />
        ),
      },
    ],
    caption: t({
      description: "What an example shows: an essay's graded result.",
      message: "An essay, graded",
    }),
    description: t(
      "Write your exam's essay and get feedback by its criteria: what improved, what to work on next, quoted from your own text. Start free.",
    ),
    example: exam.goal,
    questions: [
      {
        answer: t(
          "Exams with a written part whose criteria we can read, from national exams to language exams.",
        ),
        id: "which",
        question: t("Which exams does it work for?"),
      },
      {
        answer: t(
          "No. It's our estimate by the exam's criteria, to show what to work on. It isn't an official score.",
        ),
        id: "official",
        question: t("Is the score official?"),
      },
      freeQuestion,
    ],
    related: ["mock-exams", "mistake-review", "personal-tutor"],
    title: t("Writing feedback by your exam's own criteria | Zoonk"),
  };
}
