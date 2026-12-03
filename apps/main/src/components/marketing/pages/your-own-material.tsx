import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { MistakeNotebook } from "../scenes/exam-scenes";
import { MatrixMindMap } from "../scenes/mind-map-scenes";
import { MaterialScene, SchoolPlan } from "../scenes/plan-scenes";
import { FileHeap } from "../scenes/sticks-pains";

export async function getYourOwnMaterialPage(): Promise<MarketingPageContent> {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);
  const limits = getFreePlanLimits();

  return {
    art: <FileHeap />,
    beats: [
      {
        art: <MaterialScene />,
        body: t(
          "PDF, Word and PowerPoint files, photos, text or a link. The plan teaches what they cover.",
        ),
        fix: t("Hand them in, get a plan."),
        pain: t("My files are everywhere."),
      },
      {
        art: <SchoolPlan />,
        body: t(
          "Tell us the date, and the plan fits what your material covers into the days before it.",
        ),
        fix: t("Sized to the days you have."),
        link: { label: t("How school and college plans work"), slug: "school-and-college" },
        pain: t("The exam is in two weeks."),
      },
      {
        art: <MatrixMindMap />,
        body: t("Each lesson and chapter from your material gets a mind map, on one page."),
        fix: t("Each chapter on one page."),
        link: { label: t("How mind maps work"), slug: "mind-maps" },
        pain: t("My slides are a wall of text."),
      },
      {
        art: <MistakeNotebook rows={[t("Determinants"), t("Matrix multiplication")]} />,
        body: t(
          "Your material becomes lessons with questions, and every miss comes back until you get it right.",
        ),
        fix: t("Lessons that ask, and misses that come back."),
        link: { label: t("How mistake review works"), slug: "mistake-review" },
        pain: t("I reread my notes and nothing sticks."),
      },
    ],
    description: t(
      "Upload your PDF, slides, photos of your notes or a link, and Zoonk builds a study plan from them with short lessons, mind maps and reviews. Start free.",
    ),
    example: goals["school-and-college"],
    lead: t(
      "Upload your PDF, slides, photos of your notes or a link. We build a plan from them and teach what they cover.",
    ),
    pain: t("What's on my test is in my teacher's slides."),
    promise: t("A study plan from your own material."),
    questions: [
      {
        answer: t(
          "PDF, Word and PowerPoint files, text files, photos, pasted text or a link to a page. Each file can be up to 20 MB, with up to 5 for each goal.",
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
      {
        answer: t("A free account can upload {count} files a day.", {
          count: String(limits.uploadsPerDay ?? 0),
        }),
        id: "free",
        pricing: true,
        question: t("Is uploading free?"),
      },
    ],
    siblings: {
      slugs: ["school-and-college", "exam-prep", "career-change", "mind-maps", "study-plan"],
      title: t({
        description:
          "Heading above links to other Zoonk features that go well with this one (such as mock exams or mistake review). It means “what to use alongside it”, not which exams or tools it is compatible with. A short heading, no question mark.",
        message: "What your own material works with",
      }),
    },
    title: t("Your own material: a study plan from your PDFs and notes | Zoonk"),
  };
}
