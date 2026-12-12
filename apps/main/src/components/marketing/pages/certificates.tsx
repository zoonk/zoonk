import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { IdeaPlate, Stage } from "../feature-stage";
import { b } from "../feature-words";
import { em } from "../index-hero";
import { Plate } from "../site-pieces";
import { getFreeQuestion } from "./shared-questions";

export async function getCertificatesPage(): Promise<FeaturePageContent> {
  const [t, goals, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getFreeQuestion(),
  ]);

  return {
    closing: goals["language-learning"],
    description: t(
      "Finish a course or a language level on Zoonk and earn a certificate with your name, to share with a link or add to LinkedIn. Start free.",
    ),
    example: goals["career-change"],
    headline: t.rich({
      description:
        "The Certificates page's headline: a certificate for every course the learner finishes. <em> marks the highlighted phrase.",
      message: "Proof for <em>each course you finish.</em>",
      values: { em },
    }),
    hero: (
      <>
        <i aria-hidden="true" className="st-drop" />
        <Stage
          notes={[
            { at: 0.48, side: "left", text: t("Your name") },
            { at: 0.6, side: "right", text: t("The course you finished, and its level") },
          ]}
          solo
        >
          <Plate
            alt={t(
              "A certificate of completion for Sam Rivera in Data analysis with SQL, beginner level.",
            )}
            name="certificateCourse"
          />
        </Stage>
      </>
    ),
    ideas: [
      {
        headline: t("For each language level, too."),
        label: t({
          description: "The word beside an idea's number: certificates for a language level.",
          message: "Languages",
        }),
        lead: t(
          "Finish a level of a language and get its certificate, with what you can do at that level.",
        ),
        scene: (
          <IdeaPlate
            alt={t(
              "A verified certificate for Spanish B1, with what the learner can do at that level.",
            )}
            name="certificateLanguage"
          />
        ),
      },
    ],
    mood: "proud",
    questions: [
      {
        answer: t(
          "No. It shows what you finished on Zoonk. It isn't an official exam result or a degree.",
        ),
        id: "official",
        question: t("Is it an official certificate?"),
      },
      {
        answer: t("Yes. Each certificate has a button to add it to your LinkedIn profile."),
        id: "linkedin",
        question: t("Can I add it to LinkedIn?"),
      },
      freeQuestion,
    ],
    related: ["challenges", "study-plan", "skip-what-you-know"],
    statement: t.rich({
      description:
        "The Certificates page's statement: the pain, then what a certificate does. <b> marks the two sentences drawn in full ink; the middle one is lighter.",
      message:
        "<b>Finishing a course should count for something.</b> Weeks of work, and nothing to show anyone. <b>Now there's a page with your name on it.</b>",
      values: { b },
    }),
    title: t("Certificates for each course and level you finish | Zoonk"),
  };
}
