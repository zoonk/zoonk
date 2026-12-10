import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { MistakeNotebook } from "../scenes/exam-scenes";
import { SchoolPlan } from "../scenes/material-scenes";
import { MatrixMindMap } from "../scenes/mind-map-scenes";
import { LinearAlgebraChat } from "../scenes/tutor-chat-scenes";
import { getAiLessonsQuestion, getFreeQuestion } from "./shared-questions";

export async function getSchoolAndCollegePage(): Promise<MarketingPageContent> {
  const freeQuestion = await getFreeQuestion();

  const [t, goals, aiQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getAiLessonsQuestion(),
  ]);

  return {
    art: <SchoolPlan />,
    beats: [
      {
        art: <MatrixMindMap />,
        body: t(
          "Every lesson and every chapter has a mind map, so you see the big idea and its parts before the details.",
        ),
        feature: "mind-maps",
        headline: t("A whole chapter on one page."),
      },
      {
        art: <LinearAlgebraChat />,
        body: t({
          description:
            "The personal tutor: in a lesson, the learner asks about the exercise on screen. “The question you're on” means that exercise, so don't write “ask a question about the question”: say “the exercise you're answering” or “where you're stuck”.",
          message:
            "Ask about the question you're on, your answer or the lesson, in your own words. The answer starts from where you are.",
        }),
        feature: "personal-tutor",
        headline: t("Ask the question you didn't ask in class."),
      },
      {
        art: <MistakeNotebook rows={[t("Determinants"), t("Matrix multiplication")]} />,
        body: t(
          "A wrong answer is saved with the reason you missed it. It comes back another day and leaves only when you get it right.",
        ),
        feature: "mistake-review",
        headline: t("Every miss comes back until you get it right."),
      },
    ],
    description: t(
      "Upload your class slides, notes or syllabus, and Zoonk builds a study plan from them: short lessons on what your exam covers, a few at a time. Start free.",
    ),
    example: goals["school-and-college"],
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
      aiQuestion,
      freeQuestion,
    ],
    related: [
      "your-own-material",
      "mind-maps",
      "personal-tutor",
      "mistake-review",
      "mock-exams",
      "spaced-review",
      "study-plan",
      "short-lessons",
    ],
    title: t("School and college: a study plan from your class material | Zoonk"),
  };
}
