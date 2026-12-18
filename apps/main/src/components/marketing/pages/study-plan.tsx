import { GoalExampleLink } from "@/components/public/goal-form";
import { getAppLocale } from "@/i18n/locale";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { type PlateName } from "@/lib/public/plate-stills";
import { getExtracted } from "next-intl/server";
import { ExampleTabs } from "../example-tabs";
import { FEATURE_FORM_ID, type FeaturePageContent } from "../feature-page";
import { IdeaPlate, Stage, stagePicture } from "../feature-stage";
import { b } from "../feature-words";
import { em } from "../index-hero";
import { getFeatureNames, getSolutionNames } from "../marketing-names";
import { Plate, Said } from "../site-pieces";
import { getFreeQuestion } from "./shared-questions";

const EXAMPLES = [
  { plate: "planExam", slug: "exam-prep" },
  { plate: "planLanguage", slug: "language-learning" },
  { plate: "planCareer", slug: "career-change" },
] as const satisfies readonly { plate: PlateName; slug: string }[];

export async function getStudyPlanPage(): Promise<FeaturePageContent> {
  const [t, goals, solutions, names, freeQuestion, locale] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getSolutionNames(),
    getFeatureNames(),
    getFreeQuestion(),
    getAppLocale(),
  ]);

  function notesFor(name: PlateName) {
    const { height, inset, planRows: rows } = stagePicture({ locale, name });

    if (!rows) {
      throw new Error(`Missing study plan row positions for ${locale}/${name}`);
    }

    const at = (y: number) => (inset + y) / height;

    return [
      { at: at(rows.lesson), side: "left", text: t("The next lesson, ready to start") },
      { at: at(rows.review), side: "right", text: t("A review mixed in") },
      { at: at(rows.practice), side: "left", text: t("Practice on what you learned") },
      { at: at(rows.following), side: "right", text: t("What comes after") },
    ] as const;
  }

  return {
    closing: goals["career-change"],
    description: t(
      "Tell Zoonk your goal. It builds a study plan that puts everything in order and gives you a few short lessons at a time, with reviews built in. Start free.",
    ),
    example: goals["exam-prep"],
    headline: t.rich({
      description:
        "The Study plan page's headline. <em> marks the highlighted word, drawn in the accent color.",
      message: "Know what to study <em>today.</em>",
      values: { em },
    }),
    hero: (
      <ExampleTabs
        label={t("Example goals")}
        tabs={EXAMPLES.map(({ slug }) => ({ id: slug, name: solutions[slug].name }))}
      >
        {EXAMPLES.map(({ plate, slug }) => (
          <div key={slug}>
            <div className="st-asked">
              <Said
                lead={t("I want to")}
                words={
                  <GoalExampleLink
                    className="st-goal-choice hit-area relative"
                    formId={FEATURE_FORM_ID}
                    words={goals[slug]}
                  />
                }
              />
            </div>
            <Stage notes={notesFor(plate)} solo>
              <Plate
                alt={t({
                  description:
                    "Describes a picture of the app for screen readers: today's lessons in a study plan.",
                  message:
                    "Today in a plan to {goal}: how far along its stage is, then its lessons, one done, the next ready, a review and a practice among them, and what comes after.",
                  values: { goal: goals[slug] },
                })}
                name={plate}
              />
            </Stage>
          </div>
        ))}
      </ExampleTabs>
    ),
    ideas: [
      {
        headline: t("See how far you’ve come."),
        label: t({
          description:
            "The word beside an idea's number on the Study plan page: the whole plan, as numbered stages.",
          message: "Your path",
        }),
        lead: t(
          "Your plan comes in short stages of about ten lessons, so the end of the next one is never far. Nothing is locked, and a lesson you skip waits at the end, ready to add back.",
        ),
        scene: (
          <IdeaPlate
            alt={t(
              "A plan in numbered stages: the first done, the second open on its topics and the challenge that ends it, the next ones ahead, and the lessons it skipped.",
            )}
            name="planPath"
          />
        ),
      },
      {
        headline: t("Skip what you already know."),
        label: names["skip-what-you-know"].name,
        lead: t("A short test finds what you know, and your plan skips those lessons."),
        link: { name: names["skip-what-you-know"].name, slug: "skip-what-you-know" },
        scene: (
          <IdeaPlate
            alt={t("A test passed, and the lessons it lets the plan skip.")}
            name="planTestOut"
          />
        ),
      },
      {
        headline: t("Or build it from your own material."),
        label: names["your-own-material"].name,
        lead: t("Attach your notes, a syllabus or a PDF, and your plan follows it."),
        link: { name: names["your-own-material"].name, slug: "your-own-material" },
        scene: (
          <IdeaPlate
            alt={t(
              "What we understood from a learner’s math class notes, before their plan is made.",
            )}
            name="planNotes"
          />
        ),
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
    related: ["short-lessons", "spaced-review", "study-reminders"],
    statement: t.rich({
      description:
        "The Study plan page's statement: the pain, then what the plan does. <b> marks the two sentences drawn in full ink; the middle one is lighter.",
      message:
        "<b>A big goal doesn’t tell you where to start.</b> Each day you’d have to work out what comes next and what to go over again. <b>Your plan does.</b>",
      values: { b },
    }),
    title: t("Study plan: a few lessons at a time, as often as you like | Zoonk"),
  };
}
