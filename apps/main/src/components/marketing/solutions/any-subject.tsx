import { getMorePlans } from "@/components/demo/demo-plans-story";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getFeatureHref } from "@/lib/public/marketing-pages";
import { getExtracted } from "next-intl/server";
import { em } from "../index-hero";
import { getAiLessonsQuestion } from "../pages/shared-questions";
import { Plate, Scene, Stem, ToolDoor } from "../site-pieces";
import { type SolutionContent, ink } from "../solution-page";

/** The three questions a visitor asks first, the first one open. */
async function getAnySubjectQuestions(): Promise<SolutionContent["questions"]> {
  const [t, aiQuestion] = await Promise.all([getExtracted("marketing"), getAiLessonsQuestion()]);

  return [
    {
      answer: t(
        "Try music, physics, history, public speaking or a subject of your own. You can play a chord in one lesson and run an experiment in another.",
      ),
      id: "what",
      question: t("What can I learn?"),
    },
    {
      answer: t(
        "As much as you like. Each lesson takes a few minutes, and one is enough for a day.",
      ),
      id: "time",
      question: t("How much time does it take?"),
    },
    aiQuestion,
  ];
}

async function getRelatedFeatures(): Promise<SolutionContent["also"]> {
  const t = await getExtracted("marketing");

  return {
    cells: [
      {
        alt: t("A certificate for a quantum physics course, with the learner’s name."),
        feature: "certificates",
        plate: "anythingCertificate",
        what: t("One for each course or level you finish"),
      },
      {
        alt: t("An email reminder set for the time you picked."),
        feature: "study-reminders",
        plate: "anythingReminders",
        what: t("An email at the time you pick"),
      },
    ],
    span: "half",
  };
}

export async function getAnySubjectSolution(): Promise<SolutionContent> {
  const [t, also, goals, more, questions] = await Promise.all([
    getExtracted("marketing"),
    getRelatedFeatures(),
    getExampleGoals(),
    getMorePlans("learn-anything"),
    getAnySubjectQuestions(),
  ]);

  const goal = goals["learn-anything"];

  return {
    also,
    description: t(
      "Tell Zoonk what you’re curious about. You get a course from scratch in lessons of a few minutes, with mind maps and challenges along the way. Start free.",
    ),
    examples: [
      goal,
      more[0].goal,
      more[1].goal,
      t({
        description:
          "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”).",
        message: "learn to draw portraits",
      }),
    ],
    ideas: [
      {
        feature: "short-lessons",
        headline: t("Start from what you wonder about."),
        label: t({
          description: "An idea's label on the Any subject page: where learning starts.",
          message: "A question",
        }),
        lead: t("Ask one question and get it explained as a short lesson, no account needed."),
        scene: (
          <Scene>
            <ToolDoor
              action={t({ description: "The Ask a question box's button.", message: "Explain it" })}
              href={getFeatureHref("short-lessons")}
              lead={t({
                description:
                  "The Ask a question box starts with this word; the visitor types what to explain after it, as in “Explain how inflation works”.",
                message: "Explain",
              })}
              words={t({
                description:
                  "An example in the Ask a question box, after “Explain”: something a curious visitor asks.",
                message: "whether light is a wave or a particle",
              })}
            />
            <Stem />
            <Plate
              alt={t("A short lesson’s question: is light a wave or a particle?")}
              name="anythingLight"
            />
          </Scene>
        ),
      },
      {
        feature: "study-plan",
        headline: t("Then a whole course, bit by bit."),
        label: t({
          description: "An idea's label on the Any subject page.",
          message: "The course",
        }),
        lead: t("Tell us what you want to understand, and your plan starts from scratch."),
        scene: (
          <Scene>
            <Plate
              alt={t(
                "Today’s lessons in a plan about quantum physics, the next one ready to start.",
              )}
              name="homePlan"
            />
          </Scene>
        ),
      },
      {
        feature: "hands-on-practice",
        headline: t("Hear what one note changes."),
        label: t("Music"),
        lead: t("Play a major chord on the keyboard. Change one note to hear the minor chord."),
        scene: (
          <Scene>
            <Plate
              alt={t("A piano keyboard with the three notes of a C major chord marked.")}
              name="practicePiano"
            />
          </Scene>
        ),
      },
      {
        feature: "personal-tutor",
        headline: t("Ask whatever comes next."),
        label: t({
          description: "An idea's label on the Any subject page.",
          message: "Your questions",
        }),
        lead: t("Didn’t click? Ask for another example, a simpler explanation or the next step."),
        scene: (
          <Scene>
            <Plate
              alt={t("The personal tutor giving another example for the exercise on screen.")}
              name="anythingTutor"
            />
          </Scene>
        ),
      },
      {
        feature: "challenges",
        headline: t("A rival to beat along the way."),
        label: t({
          description: "An idea's label on the Any subject page.",
          message: "The fun part",
        }),
        lead: t("Every ten lessons or so, a rival challenges you on what you’ve learned."),
        scene: (
          <Scene>
            <Plate alt={t("A challenge question against the Trickster.")} name="anythingDuel" />
          </Scene>
        ),
      },
    ],
    mood: "wow",
    promise: t.rich({
      description:
        "The Any subject page's headline. <em> marks the highlighted phrase, drawn in the accent color.",
      message: "Learn what you’re <em>curious about.</em>",
      values: { em },
    }),
    questions,
    statement: t.rich({
      description:
        "The Any subject page's statement. <ink> marks the two sentences drawn in full ink; the middle one is drawn faint.",
      message:
        "<ink>You’ve always wanted to understand it.</ink> A thick book is hard to start, and a video is gone before it sticks. <ink>Short lessons get you going.</ink>",
      values: { ink },
    }),
    title: t("Learn anything: a course from scratch, a few minutes at a time | Zoonk"),
  };
}
