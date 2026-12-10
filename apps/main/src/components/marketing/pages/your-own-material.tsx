import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { MaterialScene, SchoolPlan } from "../scenes/material-scenes";
import { MatrixMindMap } from "../scenes/mind-map-scenes";
import { getFreeQuestion } from "./shared-questions";

export async function getYourOwnMaterialPage(): Promise<MarketingPageContent> {
  const freeQuestion = await getFreeQuestion();
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return {
    art: <MaterialScene />,
    beats: [
      {
        art: <SchoolPlan />,
        body: t(
          "A short test finds what you need most. Then your plan follows your material, a few short lessons at a time.",
        ),
        headline: t("Start on it today."),
      },
      {
        art: <MatrixMindMap />,
        body: t("Each lesson and chapter from your material gets a mind map, on one page."),
        headline: t("Each chapter on one page."),
      },
    ],
    description: t(
      "Upload your PDF, slides, photos of your notes or a link, and Zoonk builds a study plan from them with short lessons, mind maps and reviews. Start free.",
    ),
    example: goals["school-and-college"],
    questions: [
      {
        answer: t(
          "PDF, Word and PowerPoint files, text files, photos, scanned PDFs, pasted text or a link to a page. Each file can be up to 20 MB, with up to 5 for each goal.",
        ),
        id: "upload",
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
    related: ["mind-maps", "study-plan", "short-lessons"],
    title: t("Your own material: a study plan from your PDFs and notes | Zoonk"),
  };
}
