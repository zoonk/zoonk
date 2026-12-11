import { getUnderstoodStory } from "@/components/demo/demo-study-story";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { IdeaPlate, Pair, Stage } from "../feature-stage";
import { b } from "../feature-words";
import { em } from "../index-hero";
import { Plate } from "../site-pieces";
import { getFreeQuestion } from "./shared-questions";

export async function getYourOwnMaterialPage(): Promise<FeaturePageContent> {
  const [t, goals, biology, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getUnderstoodStory("biology"),
    getFreeQuestion(),
  ]);

  return {
    closing: goals["school-and-college"],
    description: t(
      "Attach your notes, a syllabus or a PDF, and Zoonk builds a study plan from it: short lessons that follow your material. Start free.",
    ),
    example: biology.goal,
    headline: t.rich({
      description:
        "The Your own material page's headline: a study plan made from the visitor's own notes. <em> marks the highlighted word.",
      message: "A plan from <em>your</em> notes.",
      values: { em },
    }),
    hero: (
      <>
        <i aria-hidden="true" className="st-drop" />
        <Stage
          notes={[
            { at: 0.3, side: "left", text: t("Your goal, read back") },
            { at: 0.52, side: "left", text: t("Your file, by name") },
            { at: 0.84, side: "left", text: t("Fix anything we got wrong") },
            { at: 0.45, side: "right", text: t("Lessons from your file") },
          ]}
        >
          <Pair>
            {[
              <Plate
                alt={t({
                  description:
                    "Describes a picture of the app for screen readers: what Zoonk read from an attached file.",
                  message:
                    "What we understood from {file}: the goal, the file it came from, and buttons to fix something or confirm.",
                  values: { file: biology.file },
                })}
                key="understood"
                name="materialUnderstood"
              />,
              <Plate
                alt={t("Today's lessons in the plan made from that biology chapter.")}
                key="plan"
                name="materialPlan"
              />,
            ]}
          </Pair>
        </Stage>
      </>
    ),
    ideas: [
      {
        headline: t("Notes, slides or a photo of the board."),
        label: t({
          description: "The word beside an idea's number: the kinds of files a learner can attach.",
          message: "Any file",
        }),
        lead: t(
          "Attach a PDF, Word or PowerPoint file, a photo or a scanned page, or paste your own text.",
        ),
        scene: (
          <IdeaPlate
            alt={t(
              "What we understood from a learner's math class notes, before their plan is made.",
            )}
            name="materialNotes"
          />
        ),
      },
      {
        headline: t("Or a course's syllabus."),
        label: t({
          description: "The word beside an idea's number: a course's or an exam's syllabus.",
          message: "Syllabus",
        }),
        lead: t("Upload the syllabus, and your plan follows the course."),
        scene: (
          <IdeaPlate
            alt={t(
              "What we understood from a marketing course's syllabus, before the plan is made.",
            )}
            name="materialSyllabus"
          />
        ),
      },
    ],
    mood: "happy",
    questions: [
      {
        answer: t(
          "PDF, Word and PowerPoint files, text files, photos, scanned pages, pasted text or a link to a page.",
        ),
        id: "what",
        question: t("What can I upload?"),
      },
      {
        answer: t(
          "Yes. If we can't find an exam's official documents, upload its syllabus or guide and the plan follows it.",
        ),
        id: "syllabus",
        question: t("Can I use an exam's syllabus?"),
      },
      freeQuestion,
    ],
    related: ["study-plan", "mind-maps", "personal-tutor"],
    statement: t.rich({
      description:
        "The Your own material page's statement: the pain, then what we do. <b> marks the two sentences drawn in full ink; the middle one is lighter.",
      message:
        "<b>Your class has its own order and its own words.</b> A course made for everyone won't follow them. <b>A plan from your material will.</b>",
      values: { b },
    }),
    title: t("Your own material: a study plan from your PDFs and notes | Zoonk"),
  };
}
