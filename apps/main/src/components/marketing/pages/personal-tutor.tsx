import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { ExamSubjects } from "../scenes/exam-scenes";
import { SavedMiss, TutorMemory } from "../scenes/practice-scenes";
import { TutorChat } from "../scenes/tutor-chat-scenes";

export async function getPersonalTutorPage(): Promise<MarketingPageContent> {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);
  const limits = getFreePlanLimits();

  return {
    art: <TutorChat />,
    beats: [
      {
        art: <SavedMiss />,
        body: t(
          "After you check an answer, ask why yours was wrong, or for another way to see it.",
        ),
        fix: t("Ask why, in your own words."),
        pain: t("I read the explanation and still don't get it."),
      },
      {
        art: <ExamSubjects />,
        body: t("Ask what comes next, why a topic is in your plan or how two ideas connect."),
        fix: t("Ask about the chapter, or your whole plan."),
        link: { label: t("How the study plan works"), slug: "study-plan" },
        pain: t("I don't know how this fits with the rest."),
      },
      {
        art: <TutorMemory />,
        body: t(
          "Tell it about your job, your week or how you learn best, and your lessons, plan and answers fit it. You can see what it remembers, undo any of it or turn it off.",
        ),
        fix: t("It remembers what you tell it."),
        pain: t("I have to explain myself every time."),
      },
    ],
    description: t({
      description:
        "The personal tutor: in a lesson, the learner asks about the exercise on screen. “The question you're on” means that exercise, so don't write “ask a question about the question”: say “the exercise you're answering” or “where you're stuck”.",
      message:
        "Ask about the question you're on, your answer, the lesson or your plan. Zoonk's personal tutor answers from where you are and remembers what you tell it. Start free.",
    }),
    example: goals["exam-prep"],
    lead: t({
      description:
        "The personal tutor: in a lesson, the learner asks about the exercise on screen. “The question you're on” means that exercise, so don't write “ask a question about the question”: say “the exercise you're answering” or “where you're stuck”.",
      message:
        "Ask about the question you're on, your answer, the lesson or your plan. The answer starts from where you are, and it remembers what you tell it.",
    }),
    questions: [
      {
        answer: t(
          "A free account can ask {day} questions a day, up to {month} a month. More come with a subscription.",
          {
            day: String(limits.tutorMessagesPerDay ?? 0),
            month: String(limits.tutorMessagesPer30Days ?? 0),
          },
        ),
        id: "free",
        pricing: true,
        question: t("Is asking free?"),
      },
      {
        answer: t(
          "No. It's AI, answering from your lesson, your answer and your plan. AI can make mistakes. See one? Tell us and we'll look into it.",
        ),
        id: "person",
        question: t("Is it a real person?"),
      },
      {
        answer: t("Yes. You see what it remembers, undo any of it, or turn memory off."),
        id: "memory",
        question: t("Can I take back what it remembers?"),
      },
      {
        answer: t(
          "Yes. After a speaking call, ask about it from the call's result. You can also ask outside any lesson, and if you say you want to learn something new, it can start that plan for you.",
        ),
        id: "beyond-lessons",
        question: t("Can I ask about more than lessons?"),
      },
    ],
    siblings: {
      slugs: [
        "mistake-review",
        "short-lessons",
        "exam-prep",
        "school-and-college",
        "mind-maps",
        "study-plan",
      ],
      title: t({
        description:
          "Heading above links to other Zoonk features that go well with this one (such as mock exams or mistake review). It means “what to use alongside it”, not which exams or tools it is compatible with. A short heading, no question mark.",
        message: "What asking works with",
      }),
    },
    title: t({
      description:
        "The personal tutor: in a lesson, the learner asks about the exercise on screen. “The question you're on” means that exercise, so don't write “ask a question about the question”: say “the exercise you're answering” or “where you're stuck”.",
      message: "Personal tutor: ask about the question you're on | Zoonk",
    }),
  };
}
