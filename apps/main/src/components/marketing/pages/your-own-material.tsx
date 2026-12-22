import { getUnderstoodStory } from "@/components/demo/demo-study-story";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { Scene, back } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { HeroGoal } from "../hero-goal";
import { Cast, Piece, Prop } from "../poster-art";
import { FileSheet } from "./drawings";
import { getFreeQuestion } from "./shared-questions";

/** Files on the left, what Zoonk read from one of them, and the plan it became. */
async function FilesScene({ file }: { file: string }) {
  const t = await getExtracted("marketing");

  return (
    <Scene height={740} phone={560} width={1440}>
      <FileSheet at={[60, 60, 230, -12]} color="#d92f5b" kind="PDF" phone={[4, 20, 118, -12]} />
      <FileSheet
        at={[230, 110, 230, 6]}
        color="#1a45f6"
        kind="DOC"
        layer={3}
        phone={[96, 10, 118, 4]}
      />
      <FileSheet
        at={[90, 330, 230, 8]}
        color="#d9560b"
        kind="PPT"
        layer={4}
        phone={[190, 24, 118, -4]}
      />
      <FileSheet
        at={[270, 400, 230, -7]}
        color="#00857a"
        kind="JPG"
        layer={5}
        phone={[272, 14, 118, 10]}
      />
      <Piece
        alt={t({
          description:
            "Describes a picture of the app for screen readers: what Zoonk read from an attached file.",
          message:
            "What we understood from {file}: the goal, the file it came from, and buttons to fix something or confirm.",
          values: { file },
        })}
        at={[530, 60, 400, 0]}
        eager
        layer={6}
        name="understoodBiology"
        phone={[45, 130, 300, 0]}
      />
      <Piece
        alt={t("Today’s lessons in the plan made from that biology chapter.")}
        at={[950, 110, 400, 5]}
        layer={3}
        name="planMaterial"
        phone={null}
      />
    </Scene>
  );
}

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
    hero: (
      <CenterHero
        scene={<FilesScene file={biology.file} />}
        title={t.rich({
          description:
            "The Your own material page's headline: a study plan made from the visitor's own notes. <em> marks the part on its own line.",
          message: "A plan from <em>your notes.</em>",
          values: { em },
        })}
        tone="violet"
      >
        <HeroGoal example={biology.goal} />
      </CenterHero>
    ),
    ideas: [
      {
        headline: t.rich({
          description:
            "On the Your own material page: the kinds of files a learner can attach. <em> marks the part on its own line.",
          message: "Notes, slides or <em>a photo of the board.</em>",
          values: { em },
        }),
        id: "files",
        lead: t(
          "Attach a PDF, Word or PowerPoint file, a photo or a scanned page, or paste your own text.",
        ),
        scene: (
          <Scene height={840} phone={550}>
            <Piece
              alt={t(
                "What we understood from a learner’s math class notes, before their plan is made.",
              )}
              at={[10, 100, 430, 3]}
              name="understoodNotes"
              phone={[14, 30, 312, 2]}
            />
            <Prop at={[430, 480, 290, 7]} layer={4} name="photography" phone={[232, 435, 160, 7]} />
          </Scene>
        ),
        tone: "peach",
      },
      {
        headline: t.rich({
          description:
            "On the Your own material page: a plan can follow a course's syllabus. <em> marks the part on its own line.",
          message: "Or your <em>syllabus.</em>",
          values: { em },
        }),
        id: "syllabus",
        lead: t("Upload the syllabus, and your plan follows the course."),
        scene: (
          <Scene height={820} phone={530}>
            <Piece
              alt={t(
                "What we understood from a marketing course’s syllabus, before the plan is made.",
              )}
              at={[20, 100, 430, -3]}
              name="understoodMarketing"
              phone={[14, 30, 312, -2]}
            />
            <Cast at={[420, 500, 225, 7]} layer={4} name="zu-happy" phone={[244, 395, 140, 7]} />
          </Scene>
        ),
        tone: "sky",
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
          "Yes. If we can’t find an exam’s official documents, upload its syllabus or guide and the plan follows it.",
        ),
        id: "syllabus",
        question: t("Can I use an exam’s syllabus?"),
      },
      freeQuestion,
    ],
    related: ["study-plan", "mind-maps", "personal-tutor", "short-lessons"],
    statement: t.rich({
      description:
        "The Your own material page's problem, then what we do. <back> marks the first sentence, drawn lighter.",
      message: "<back>A course made for everyone won’t follow your class.</back> Your plan will.",
      values: { back },
    }),
    title: t("Your own material: a study plan from your PDFs and notes | Zoonk"),
  };
}
