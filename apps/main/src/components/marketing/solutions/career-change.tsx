import { getMorePlans } from "@/components/demo/demo-plans-story";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { type PropName } from "@/lib/public/tones";
import { getGoalStartHref } from "@zoonk/learner-web/lib/goals/goal-start-hrefs";
import { Scene } from "@zoonk/ui/components/poster";
import { Field, Headline, type Tone, em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { PosterRail } from "@zoonk/ui/components/poster-rail";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { HeroGoal } from "../hero-goal";
import { getSpeechIdea } from "../pages/hands-on-ideas";
import { getAiLessonsQuestion } from "../pages/shared-questions";
import { Cast, Piece, Poster, Prop } from "../poster-art";
import { type SolutionContent } from "../solution-page";

async function getProjectManagerGoal(): Promise<string> {
  const t = await getExtracted("marketing");

  return t({
    description:
      "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”).",
    message: "become a project manager",
  });
}

async function CareerHero() {
  const [t, goals, more, projectManager] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getMorePlans("career-change"),
    getProjectManagerGoal(),
  ]);

  const goal = goals["career-change"];

  return (
    <SplitHero
      lead={t("What the job asks for, in order, minus what you already know.")}
      scene={
        <Scene height={880} phone={620}>
          <Piece
            eager
            alt={t("The first lessons of a plan to become a data analyst.")}
            at={[180, 90, 440, 3]}
            layer={3}
            name="planCareer"
            phone={[35, 40, 325, 2]}
          />
          <Prop
            eager
            at={[-25, 400, 250, -8]}
            layer={4}
            name="data-science"
            phone={[-18, 432, 126, -8]}
          />
          <Cast
            eager
            at={[400, 560, 230, 8]}
            layer={4}
            name="zu-happy"
            phone={[235, 440, 140, 8]}
          />
        </Scene>
      }
      title={t.rich({
        description: "The Career change page's headline. <em> marks the part on its own line.",
        message: "Get ready for <em>your next job.</em>",
        values: { em },
      })}
      tone="violet"
    >
      <HeroGoal example={goal} examples={[goal, more[0].goal, more[1].goal, projectManager]} />
    </SplitHero>
  );
}

/** A job as a poster: onboarding opens with it already in the box. */
function JobPoster({
  children,
  goal,
  prop,
  tone,
}: {
  children: ReactNode;
  goal: string;
  prop: PropName;
  tone: Exclude<Tone, "paper">;
}) {
  return (
    <Poster
      height={500}
      room={[165, 185]}
      href={getGoalStartHref(goal)}
      prefetch={false}
      rel="nofollow"
      title={children}
      tone={tone}
    >
      <Prop at={[25, 170, 300]} name={prop} phone={[30, 200, 290]} />
    </Poster>
  );
}

/** The page's problem as the choice it starts from: jobs side by side, each one a plan to open. */
async function Jobs() {
  const [t, goals, more, projectManager] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getMorePlans("career-change"),
    getProjectManagerGoal(),
  ]);

  return (
    <Field aria-labelledby="jobs-title" tone="paper">
      <div className="st-wrap st-rail-head">
        <Headline id="jobs-title">
          {t.rich({
            description:
              "On the Career change page, over example jobs. <em> marks the part on its own line.",
            message: "You know the job <em>you want.</em>",
            values: { em },
          })}
        </Headline>
      </div>
      <PosterRail label={t("Example goals")}>
        <JobPoster goal={goals["career-change"]} prop="laptop-chart" tone="blue">
          {t.rich({
            description:
              "A job on a card, on the Career change page. <em> marks the part on its own line.",
            message: "Data <em>analyst</em>",
            values: { em },
          })}
        </JobPoster>
        <JobPoster goal={more[0].goal} prop="graphic-design" tone="peach">
          {t.rich({
            description:
              "A job on a card, on the Career change page. <em> marks the part on its own line.",
            message: "UX <em>designer</em>",
            values: { em },
          })}
        </JobPoster>
        <JobPoster goal={more[1].goal} prop="software-engineering" tone="mint">
          {t.rich({
            description:
              "A job on a card, on the Career change page. <em> marks the part on its own line.",
            message: "Software <em>developer</em>",
            values: { em },
          })}
        </JobPoster>
        <JobPoster goal={projectManager} prop="management" tone="violet">
          {t.rich({
            description:
              "A job on a card, on the Career change page. <em> marks the part on its own line.",
            message: "Project <em>manager</em>",
            values: { em },
          })}
        </JobPoster>
        <JobPoster
          goal={t({
            description:
              "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”).",
            message: "become an electrician",
          })}
          prop="electrical-work"
          tone="sky"
        >
          {t({
            description: "A job on a card, on the Career change page.",
            message: "Electrician",
          })}
        </JobPoster>
        <JobPoster
          goal={t({
            description:
              "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”).",
            message: "become a photographer",
          })}
          prop="photography"
          tone="peach"
        >
          {t({
            description: "A job on a card, on the Career change page.",
            message: "Photographer",
          })}
        </JobPoster>
      </PosterRail>
      <div className="st-rail-foot" />
    </Field>
  );
}

/** What does the job ask for, how do I learn it, what can I skip, and how do I show it. */
export async function getCareerChangeSolution(): Promise<SolutionContent> {
  const [t, goals, aiQuestion, handsOn] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getAiLessonsQuestion(),
    getSpeechIdea(),
  ]);

  return {
    also: ["mistake-review", "personal-tutor", "spaced-review", "challenges"],
    closing: t.rich({
      description:
        "The Career change page's last question, over the box where a visitor types their goal. <em> marks the part on its own line.",
      message: "What’s <em>the job?</em>",
      values: { em },
    }),
    description: t(
      "Tell Zoonk the job you want. It builds a plan of what that job asks for, in order, skips what you already know and gives you a few short lessons at a time. Start free.",
    ),
    example: goals["career-change"],
    hero: <CareerHero />,
    ideas: [
      {
        feature: "short-lessons",
        headline: t.rich({
          description:
            "On the Career change page, over a lesson that uses a real tool of the job. <em> marks the part on its own line.",
          message: "Learn with <em>the work itself.</em>",
          values: { em },
        }),
        lead: t("Lessons use what the job uses, like a real query and the table it returns."),
        scene: (
          <Scene height={880} phone={660}>
            <Cast at={[380, -96, 200, 8]} layer={1} name="zu-wow" phone={null} />
            <Piece
              alt={t("A lesson step that joins two tables with SQL, and its result.")}
              at={[100, 70, 430, -2]}
              layer={3}
              name="lessonSql"
              phone={[35, 30, 320, -2]}
            />
          </Scene>
        ),
        tone: "sky",
      },
      {
        feature: "skip-what-you-know",
        headline: t.rich({
          description:
            "On the Career change page, over a short test the learner passed. <em> marks the part on its own line.",
          message: "Skip what <em>you know.</em>",
          values: { em },
        }),
        lead: t("A short test finds it, and your plan starts after it."),
        scene: (
          <Scene height={720} phone={460}>
            <Piece
              alt={t("A short test passed, and the lessons it lets you skip.")}
              at={[50, 150, 460, -3]}
              name="testOut"
              phone={[25, 30, 335, -3]}
            />
            <Cast at={[290, 340, 290, 8]} layer={4} name="zu-cheer" phone={[210, 190, 180, 8]} />
          </Scene>
        ),
        tone: "peach",
      },
      {
        feature: "certificates",
        headline: t.rich({
          description:
            "On the Career change page, over a certificate with the learner's name. <em> marks the part on its own line.",
          message: "Finish it. <em>Show it.</em>",
          values: { em },
        }),
        lead: t("A certificate with your name on it, on a page you can share."),
        scene: (
          <Scene height={760} phone={460}>
            <Piece
              alt={t("A certificate of completion with the learner’s name.")}
              at={[20, 130, 560, 3]}
              name="certificateCourse"
              phone={[20, 40, 350, 3]}
            />
            <Cast at={[360, 420, 260, 6]} layer={4} name="zu-proud" phone={[220, 240, 160, 6]} />
          </Scene>
        ),
        tone: "blue",
      },
      { ...handsOn, feature: "hands-on-practice", tone: "mint" },
    ],
    mood: "happy",
    problem: <Jobs />,
    questions: [
      {
        answer: t(
          "Any career you can study toward, such as data analysis, design, programming, marketing or nursing. Tell us the job and we build the plan around what it asks for.",
        ),
        id: "which-careers",
        question: t("Which careers can I plan for?"),
      },
      {
        answer: t(
          "We can’t promise a job. We teach what the job asks for and show how far you’ve come. The applications and interviews are yours.",
        ),
        id: "job",
        question: t("Will this get me a job?"),
      },
      aiQuestion,
    ],
    title: t("Career change: a study plan for the job you want | Zoonk"),
  };
}
