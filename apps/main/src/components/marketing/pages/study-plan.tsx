import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getSolutionHref } from "@/lib/public/marketing-pages";
import { PosterWall, Scene, back } from "@zoonk/ui/components/poster";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { HeroGoal } from "../hero-goal";
import { getFeatureNames } from "../marketing-names";
import { Cast, GoalWords, Piece, Poster, Prop } from "../poster-art";
import { getFreeQuestion } from "./shared-questions";

async function describePlan(goal: string) {
  const t = await getExtracted("marketing");

  return t({
    description:
      "Describes a picture of the app for screen readers: today's lessons in a study plan.",
    message:
      "Today in a plan to {goal}: how far along its stage is, then its lessons, one done, the next ready, a review and a practice among them, and what comes after.",
    values: { goal },
  });
}

async function TodayScene({ goal }: { goal: string }) {
  return (
    <Scene height={900} phone={646}>
      <Cast at={[-30, 40, 270, -9]} layer={1} name="zu-happy" phone={[4, 0, 150, -8]} />
      <Piece
        alt={await describePlan(goal)}
        at={[60, 190, 540, 3]}
        eager
        layer={3}
        name="planExam"
        phone={[24, 122, 342, 2]}
      />
    </Scene>
  );
}

/** Three goals and the plan each one gets. */
async function GoalPlans() {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return (
    <Field tone="sky">
      <div className="st-wrap st-room">
        <Headline>
          {t.rich({
            description:
              "On the Study plan page, over three goals, each with the plan it gets. <em> marks the part on its own line.",
            message: "Your goal, <em>your plan.</em>",
            values: { em },
          })}
        </Headline>
        <div className="st-goal-plans">
          <PosterWall>
            <Poster
              href={getSolutionHref("language-learning")}
              size="goal"
              span={4}
              title={<GoalWords goal={goals["language-learning"]} />}
              tone="mint"
              width={387}
            >
              <Piece
                alt={await describePlan(goals["language-learning"])}
                at={[32, 235, 323, -3]}
                name="planLanguage"
                phone={[25, 195, 300, -3]}
              />
            </Poster>
            <Poster
              href={getSolutionHref("career-change")}
              size="goal"
              span={4}
              title={<GoalWords goal={goals["career-change"]} />}
              tone="violet"
              width={387}
            >
              <Piece
                alt={await describePlan(goals["career-change"])}
                at={[32, 235, 323, 2]}
                name="planCareer"
                phone={[25, 195, 300, 2]}
              />
            </Poster>
            <Poster
              href={getSolutionHref("grow-your-business")}
              size="goal"
              span={4}
              title={<GoalWords goal={goals["grow-your-business"]} />}
              tone="peach"
              width={387}
            >
              <Piece
                alt={await describePlan(goals["grow-your-business"])}
                at={[32, 235, 323, -2]}
                name="planBusiness"
                phone={[25, 195, 300, -2]}
              />
            </Poster>
          </PosterWall>
        </div>
      </div>
    </Field>
  );
}

export async function getStudyPlanPage(): Promise<FeaturePageContent> {
  const [t, goals, names, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getFeatureNames(),
    getFreeQuestion(),
  ]);

  return {
    closing: goals["career-change"],
    description: t(
      "Tell Zoonk your goal. It builds a study plan that puts everything in order and gives you a few short lessons at a time, with reviews built in. Start free.",
    ),
    hero: (
      <SplitHero
        scene={<TodayScene goal={goals["exam-prep"]} />}
        title={t.rich({
          description: "The Study plan page's headline. <em> marks the part on its own line.",
          message: "Know what to <em>study today.</em>",
          values: { em },
        })}
        tone="blue"
      >
        <HeroGoal
          choices={[goals["language-learning"], goals["career-change"], goals["learn-anything"]]}
          example={goals["exam-prep"]}
        />
      </SplitHero>
    ),
    ideas: [
      { id: "goals", section: <GoalPlans /> },
      {
        headline: t.rich({
          description:
            "On the Study plan page, over the whole plan as numbered stages. <em> marks the part on its own line.",
          message: "See how far <em>you’ve come.</em>",
          values: { em },
        }),
        id: "path",
        lead: t(
          "Your plan comes in short stages of about ten lessons, so the end of the next one is never far. Nothing is locked, and a lesson you skip waits at the end, ready to add back.",
        ),
        scene: (
          <Scene height={820} phone={540}>
            <Piece
              alt={t(
                "A plan in numbered stages: the first done, the second open on its topics and the challenge that ends it, the next ones ahead, and the lessons it skipped.",
              )}
              at={[10, 110, 440, -3]}
              name="planPath"
              phone={[14, 30, 312, -2]}
            />
            <Prop
              at={[440, 470, 260, 8]}
              layer={4}
              name="quantum-physics"
              phone={[240, 405, 145, 8]}
            />
          </Scene>
        ),
        tone: "peach",
      },
      {
        headline: t.rich({
          description:
            "On the Study plan page: a test skips the lessons the learner knows. <em> marks the part on its own line.",
          message: "Skip what <em>you already know.</em>",
          values: { em },
        }),
        id: "skip",
        lead: t("A short test finds what you know, and your plan skips those lessons."),
        link: { name: names["skip-what-you-know"].name, slug: "skip-what-you-know" },
        scene: (
          <Scene height={740} phone={420}>
            <Piece
              alt={t("A test passed, and the lessons it lets the plan skip.")}
              at={[50, 150, 500, 4]}
              name="testOut"
              phone={[20, 40, 350, 4]}
            />
            <Cast at={[330, 400, 270, 7]} layer={4} name="zu-cheer" phone={[222, 225, 160, 7]} />
          </Scene>
        ),
        tone: "mint",
      },
      {
        headline: t.rich({
          description:
            "On the Study plan page: a plan can follow the learner's own files. <em> marks the part on its own line.",
          message: "Or build it from <em>your own material.</em>",
          values: { em },
        }),
        id: "material",
        lead: t("Attach your notes, a syllabus or a PDF, and your plan follows it."),
        link: { name: names["your-own-material"].name, slug: "your-own-material" },
        scene: (
          <Scene height={840} phone={550}>
            <Piece
              alt={t(
                "What we understood from a learner’s math class notes, before their plan is made.",
              )}
              at={[10, 100, 430, -3]}
              name="understoodNotes"
              phone={[14, 30, 312, -2]}
            />
            <Prop
              at={[430, 500, 260, 8]}
              layer={4}
              name="creative-writing"
              phone={[238, 440, 145, 8]}
            />
          </Scene>
        ),
        tone: "violet",
      },
    ],
    mood: "happy",
    questions: [
      {
        answer: t(
          "You pick up at the same lesson. Nothing piles up while you’re away, and a short review brings back what you’d started to forget.",
        ),
        id: "time-away",
        question: t("What if I don’t study for a while?"),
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
    related: ["short-lessons", "spaced-review", "study-reminders", "challenges"],
    statement: t.rich({
      description:
        "The Study plan page's problem, then what the plan does. <back> marks the first sentence, drawn lighter.",
      message: "<back>A big goal doesn’t tell you where to start.</back> Your plan does.",
      values: { back },
    }),
    title: t("Study plan: a few lessons at a time, as often as you like | Zoonk"),
  };
}
