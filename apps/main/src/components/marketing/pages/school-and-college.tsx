import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { MistakeNotebook } from "../scenes/exam-scenes";
import { MatrixMindMap } from "../scenes/mind-map-scenes";
import { SchoolPlan } from "../scenes/plan-scenes";
import { SlideStack } from "../scenes/solution-pains";
import { LinearAlgebraChat } from "../scenes/tutor-chat-scenes";
import { getAiLessonsQuestion } from "./shared-questions";

export async function getSchoolAndCollegePage(): Promise<MarketingPageContent> {
  const [t, goals, aiQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getAiLessonsQuestion(),
  ]);

  const limits = getFreePlanLimits();

  return {
    art: <SlideStack />,
    beats: [
      {
        art: <SchoolPlan />,
        body: t(
          "Upload a PDF, slides, photos of your notes or a link. The plan follows what your class covers, sized to the days before the exam.",
        ),
        fix: t("Your class material, turned into lessons."),
        link: { label: t("How your own material works"), slug: "your-own-material" },
        pain: t("My teacher's slides make no sense to me."),
      },
      {
        art: <MatrixMindMap />,
        body: t(
          "Every lesson and every chapter has a mind map, so you see the big idea and its parts before the details.",
        ),
        fix: t("A whole chapter on one page."),
        link: { label: t("How mind maps work"), slug: "mind-maps" },
        pain: t("I can't see how it all fits together."),
      },
      {
        art: <LinearAlgebraChat />,
        body: t({
          description:
            "The personal tutor: in a lesson, the learner asks about the exercise on screen. “The question you're on” means that exercise, so don't write “ask a question about the question”: say “the exercise you're answering” or “where you're stuck”.",
          message:
            "Ask about the question you're on, your answer or the lesson, in your own words. The answer starts from where you are.",
        }),
        fix: t("Ask the question you didn't ask in class."),
        link: { label: t("How asking works"), slug: "personal-tutor" },
        pain: t("I'm too embarrassed to ask in class."),
      },
      {
        art: <MistakeNotebook rows={[t("Determinants"), t("Matrix multiplication")]} />,
        body: t(
          "A wrong answer is saved with the reason you missed it. It comes back another day and leaves only when you get it right.",
        ),
        fix: t("Every miss comes back until you get it right."),
        link: { label: t("How mistake review works"), slug: "mistake-review" },
        pain: t("I study the night before and go blank on the test."),
      },
    ],
    description: t(
      "Upload your class slides, notes or syllabus and tell Zoonk your exam date. It builds a study plan from your own material, sized to the days you have left. Start free.",
    ),
    example: goals["school-and-college"],
    lead: t(
      "Upload your slides, notes or syllabus and tell us the exam date. We build a plan from them, sized to the days you have left.",
    ),
    pain: t("I'm lost in class and the exam is in two weeks."),
    promise: t("School and college, with a plan from your own class material."),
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
          "Yes. High school, college and university courses all work, from your own material or from the subject's name.",
        ),
        id: "university",
        question: t("Does it work for university?"),
      },
      {
        answer: t(
          "You start free, no account needed. A free account gives you {lessons} lessons a month and {uploads} uploads a day.",
          {
            lessons: String(limits.lessonsPer30Days ?? 0),
            uploads: String(limits.uploadsPerDay ?? 0),
          },
        ),
        id: "free",
        pricing: true,
        question: t("Is it free?"),
      },
      aiQuestion,
    ],
    siblings: {
      slugs: [
        "your-own-material",
        "mind-maps",
        "personal-tutor",
        "mistake-review",
        "mock-exams",
        "spaced-review",
        "study-plan",
        "short-lessons",
      ],
      title: t("Everything your class plan comes with"),
    },
    title: t("School and college: a study plan from your class material | Zoonk"),
  };
}
