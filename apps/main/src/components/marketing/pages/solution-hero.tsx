import { type MorePlansSolution, getMorePlans } from "@/components/demo/demo-plans-story";
import { type DemoScreen } from "@/lib/public/demo-screens";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { ExampleSwitch } from "../example-chips";
import { GOAL_FORM_ID } from "../marketing-page";
import { HERO_STAGE_CLASS, PhoneScreens, SceneBlock } from "../marketing-stage";

const PLAN_SCREENS: Readonly<
  Record<MorePlansSolution, readonly [DemoScreen, DemoScreen, DemoScreen]>
> = {
  "career-change": ["plan-career-change", "plan-career-change-1", "plan-career-change-2"],
  "grow-your-business": [
    "plan-grow-your-business",
    "plan-grow-your-business-1",
    "plan-grow-your-business-2",
  ],
  "language-learning": [
    "plan-language-learning",
    "plan-language-learning-1",
    "plan-language-learning-2",
  ],
  "learn-anything": ["plan-learn-anything", "plan-learn-anything-1", "plan-learn-anything-2"],
  "school-and-college": [
    "plan-school-and-college",
    "plan-school-and-college-1",
    "plan-school-and-college-2",
  ],
};

/** A solution's hero: one example goal's plan at a time, and chips that show another's and fill the goal box. */
export async function SolutionHero({ slug }: { slug: MorePlansSolution }) {
  const [t, goals, more] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getMorePlans(slug),
  ]);

  const examples = [goals[slug], more[0].goal, more[1].goal].map((goal, index) => ({
    goal,
    screen: PLAN_SCREENS[slug][index] ?? PLAN_SCREENS[slug][0],
  }));

  return (
    <ExampleSwitch
      examples={examples.map(({ goal, screen }) => ({ id: screen, label: goal, words: goal }))}
      formId={GOAL_FORM_ID}
      label={t({
        description: "Before an example goal on a chip that writes it into the goal box.",
        message: "Try:",
      })}
      slides={examples.map(({ goal, screen }, index) => (
        <SceneBlock
          key={screen}
          scene={{
            art: (
              <PhoneScreens
                priority={index === 0}
                screens={[
                  {
                    alt: t({
                      description:
                        "Describes a picture of the app for screen readers: a study plan's next lessons.",
                      message:
                        "A study plan to {goal}: one lesson done, the next one ready, and a practice after them.",
                      values: { goal },
                    }),
                    screen,
                  },
                ]}
              />
            ),
            caption: t({
              description:
                "What an example shows: the study plan for a goal, written after “I want to”.",
              message: "A plan to {goal}",
              values: { goal },
            }),
          }}
          slug={slug}
          stageClassName={HERO_STAGE_CLASS}
        />
      ))}
    />
  );
}
