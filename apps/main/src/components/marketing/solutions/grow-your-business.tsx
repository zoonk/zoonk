import { getMorePlans } from "@/components/demo/demo-plans-story";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { Say, Scene, back } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { getExtracted } from "next-intl/server";
import { CostSection } from "../cost-section";
import { HeroGoal } from "../hero-goal";
import { getWordOfMouthIdea } from "../pages/hands-on-ideas";
import { getFreeQuestion } from "../pages/shared-questions";
import { Cast, Piece, Prop } from "../poster-art";
import { type SolutionContent } from "../solution-page";

/** "Step by step", drawn: three screens rise across the page like stairs, with Zu on the last one. */
async function BusinessHero() {
  const [t, goals, more] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getMorePlans("grow-your-business"),
  ]);

  const goal = goals["grow-your-business"];

  return (
    <SplitHero
      clip
      lead={t("One step at a time, with examples from businesses like yours.")}
      scene={
        <Scene height={780} phone={480}>
          <Prop eager at={[6, 384, 205, -4]} name="pour-over-coffee" phone={[4, 208, 118, -4]} />
          <Piece
            eager
            alt={t("A test passed, and the lessons it lets the plan skip.")}
            at={[2, 570, 222]}
            layer={3}
            name="testOut"
            phone={[-14, 310, 150]}
          />
          <Prop eager at={[238, 200, 195, 4]} name="economics" phone={[144, 112, 110, 4]} />
          <Piece
            eager
            alt={t(
              "A few lessons of a plan about a restaurant’s costs and prices, the next one ready to start.",
            )}
            at={[212, 380, 240]}
            layer={4}
            name="stageCosts"
            phone={[122, 210, 150]}
          />
          <Cast eager at={[458, -8, 224, 6]} name="zu-cheer" phone={[262, -4, 124, 6]} />
          <Piece
            eager
            alt={t(
              "A recorded request with the last question underlined and its effect explained.",
            )}
            at={[446, 190, 256]}
            layer={5}
            name="lessonSpeech"
            phone={[258, 110, 160]}
          />
        </Scene>
      }
      title={t.rich({
        description: "The Grow your business page's headline. <em> marks the part on its own line.",
        message: "Grow your business <em>step by step.</em>",
        values: { em },
      })}
      tone="peach"
    >
      <HeroGoal
        choices={[
          goal,
          more[0].goal,
          more[1].goal,
          t({
            description:
              "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”).",
            message: "bring more people to my hair salon",
          }),
        ]}
        example={goal}
      />
    </SplitHero>
  );
}

async function getBusinessQuestions(): Promise<SolutionContent["questions"]> {
  const [t, freeQuestion] = await Promise.all([getExtracted("marketing"), getFreeQuestion()]);

  return [
    {
      answer: t(
        "Finding customers, building an audience, selling, pricing, writing for your website, running the numbers. Tell us your next step and the plan follows it.",
      ),
      id: "what",
      question: t("What can I learn?"),
    },
    {
      answer: t(
        "No one can promise that, and we don’t. We teach what’s behind it, like finding customers, making an offer and selling. What you do with them is yours.",
      ),
      id: "customers",
      question: t("Will this get me customers?"),
    },
    freeQuestion,
  ];
}

/** Where do I start, does it fit a business like mine, can I ask about mine, and can I use what I have. */
export async function getGrowYourBusinessSolution(): Promise<SolutionContent> {
  const [t, goals, questions, wordOfMouth] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getBusinessQuestions(),
    getWordOfMouthIdea(),
  ]);

  return {
    also: ["mistake-review", "spaced-review", "study-reminders", "trickster"],
    closing: t.rich({
      description:
        "The Grow your business page's last question, over the box where a visitor types their goal. <em> marks the part on its own line.",
      message: "What’s your <em>next step?</em>",
      values: { em },
    }),
    cost: (side) => <CostSection {...side} />,
    description: t(
      "Tell Zoonk your next step, like your first customers or a bigger audience. It builds a plan of short lessons on what that step takes. Start free.",
    ),
    example: goals["grow-your-business"],
    hero: <BusinessHero />,
    ideas: [
      {
        feature: "study-plan",
        headline: t.rich({
          description:
            "On the Grow your business page, over a few lessons of a plan. <em> marks the part on its own line.",
          message: "Your next step, <em>a few lessons at a time.</em>",
          values: { em },
        }),
        lead: t(
          "Tell us the step you’re on, like your first customers. Your plan gives you a few short lessons on what it takes.",
        ),
        scene: (
          <Scene height={820} phone={614}>
            <Piece
              alt={t(
                "A few lessons of a plan to find a business’s first customers, the next one ready to start.",
              )}
              at={[180, 110, 440, 3]}
              name="stageBusiness"
              phone={[40, 30, 320, 2]}
            />
            <Cast at={[-45, 460, 245, -6]} layer={4} name="zu-happy" phone={[248, 446, 138, 6]} />
          </Scene>
        ),
        tone: "blue",
      },
      { ...wordOfMouth, feature: "hands-on-practice", tone: "sky" },
      {
        feature: "personal-tutor",
        headline: t.rich({
          description:
            "On the Grow your business page, over a chat with the personal tutor. <em> marks the part on its own line.",
          message: "Ask about <em>your own business.</em>",
          values: { em },
        }),
        lead: t("Ask about your own business, and get an answer that fits it."),
        scene: (
          <Scene height={840} phone={580}>
            <Cast at={[200, -10, 370, 6]} name="zu-kind" phone={[170, -10, 205, 6]} />
            <Piece
              alt={t(
                "A learner asks how to find first customers for a home bakery, and the personal tutor answers.",
              )}
              at={[60, 280, 460, -2]}
              layer={3}
              name="tutorCustomers"
              phone={[25, 160, 340, -2]}
            />
          </Scene>
        ),
        tone: "mint",
      },
      {
        feature: "your-own-material",
        headline: t.rich({
          description:
            "On the Grow your business page, over a plan made from the learner's own file. <em> marks the part on its own line.",
          message: "Learn from <em>what you’re reading.</em>",
          values: { em },
        }),
        lead: t("Attach a course, a guide or your own notes, and your plan and lessons follow it."),
        scene: (
          <Scene height={820} phone={560}>
            <Piece
              alt={t("What we understood from a marketing course’s syllabus.")}
              at={[20, 100, 430, -3]}
              name="understoodMarketing"
              phone={[30, 30, 320, -2]}
            />
            <Prop
              at={[395, 450, 240, 10]}
              layer={4}
              name="creative-writing"
              phone={[245, 350, 140, 10]}
            />
          </Scene>
        ),
        tone: "violet",
      },
    ],
    mood: "happy",
    problem: (
      <Say>
        {t.rich({
          description:
            "The Grow your business page's problem, then what Zoonk does about it. <back> marks the first part, drawn lighter.",
          message: "<back>Customers, prices, the numbers.</back> Learn each one when you need it.",
          values: { back },
        })}
      </Say>
    ),
    questions,
    title: t("Grow your business: learn what your next step takes | Zoonk"),
  };
}
