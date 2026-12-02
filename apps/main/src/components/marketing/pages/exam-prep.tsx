import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExampleSet } from "@/lib/public/examples/get-example-set";
import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { ExamDay, ExamSubjects, MistakeNotebook } from "../scenes/exam-scenes";
import { MockResult } from "../scenes/mock-scenes";
import { ExamHeap } from "../scenes/solution-pains";
import { getAiLessonsQuestion } from "./shared-questions";

export async function getExamPrepPage(): Promise<MarketingPageContent> {
  const [t, goals, { exams }, aiQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getExampleSet(),
    getAiLessonsQuestion(),
  ]);

  const lessons = getFreePlanLimits().lessonsPer30Days ?? 0;

  return {
    art: <ExamHeap />,
    beats: [
      {
        art: <ExamDay />,
        body: t(
          "Each day is a short list: what's new, what to review and what to practice, with the minutes each one takes. Miss a day and what's left comes first tomorrow.",
        ),
        fix: t("Open it and today is already planned."),
        link: { label: t("How the study plan works"), slug: "study-plan" },
        pain: t("I never know what to study today."),
      },
      {
        art: <ExamSubjects />,
        body: t(
          "We read the exam's official documents for its subjects, format, dates and scoring. A short test at the start finds what to study most, and it never removes a subject.",
        ),
        fix: t("Your plan follows the exam, subject by subject."),
        pain: t("I study what I like, not what's on the exam."),
      },
      {
        art: <MistakeNotebook />,
        body: t(
          "A wrong answer is saved with the reason you missed it. It returns another day and leaves only when you answer it right.",
        ),
        fix: t("Every miss comes back until you get it right."),
        link: { label: t("How mistake review works"), slug: "mistake-review" },
        pain: t("I keep missing the same kind of question."),
      },
      {
        art: <MockResult />,
        body: t(
          "The same sections and the same clock. You get an estimated score range, section by section, and your plan moves what you missed sooner.",
        ),
        fix: t("Sit a practice exam timed like the real one."),
        link: { label: t("How mock exams work"), slug: "mock-exams" },
        pain: t("I have no idea if I'm ready."),
      },
    ],
    description: t(
      "Tell Zoonk your exam and its date. It splits everything on the exam into a study plan for each day, brings your mistakes back and times practice exams like the real one. Start free.",
    ),
    example: goals["exam-prep"],
    lead: t(
      "Tell us the exam and the date. We split everything on it into a plan for each day, sized to the time you have.",
    ),
    pain: t("So much to study. Where do I start?"),
    promise: t("Exam prep, one planned day at a time."),
    questions: [
      {
        answer: t({
          description: "{exams} lists exams people in the reader's country study for.",
          message:
            "Any exam, such as {exams}. We read the exam's official documents to get its subjects, format and dates. If we can't find them, you can upload the syllabus or the guide you study from.",
          values: { exams },
        }),
        id: "which-exams",
        question: t("Which exams can I study for?"),
      },
      {
        answer: t(
          "You start free, no account needed, and a free account gives you {count} lessons a month. Practice exams timed like the real one come with a subscription.",
          { count: String(lessons) },
        ),
        id: "free",
        pricing: true,
        question: t("Is exam prep free?"),
      },
      {
        answer: t(
          "No. It's our estimate from your answers on a practice exam, shown as a range. It tells you where you stand and what to study next, and it isn't an official score.",
        ),
        id: "estimate",
        question: t("Is the estimated score my real score?"),
      },
      {
        answer: t(
          "What's left comes first the next day. If you fall behind, we ask whether to add time or keep your time, and show what changes before you choose.",
        ),
        id: "missed-day",
        question: t("What if I miss a day?"),
      },
      {
        answer: t(
          "You write it and we score it by the exam's own criteria, with a comment on each and the language errors marked. You can rewrite it and see what changed.",
        ),
        id: "essay",
        question: t("What if my exam has an essay?"),
      },
      aiQuestion,
    ],
    siblings: {
      slugs: [
        "study-plan",
        "short-lessons",
        "mistake-review",
        "spaced-review",
        "mock-exams",
        "writing-feedback",
        "personal-tutor",
        "your-own-material",
        "mind-maps",
      ],
      title: t("Everything your exam plan comes with"),
    },
    title: t("Exam prep: a study plan for each day until your exam | Zoonk"),
  };
}
