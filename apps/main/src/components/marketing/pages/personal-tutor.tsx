import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { ExamSubjects } from "../scenes/exam-scenes";
import { SavedMiss, TutorMemory } from "../scenes/practice-scenes";
import { UnansweredQuestion } from "../scenes/sticks-pains";
import { TutorChat } from "../scenes/tutor-chat-scenes";

export async function getPersonalTutorPage(): Promise<MarketingPageContent> {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);
  const limits = getFreePlanLimits();

  return {
    art: <UnansweredQuestion />,
    beats: [
      {
        art: <TutorChat />,
        body: t(
          "The question, your answer and the lesson are already there when you ask, so you don't have to explain.",
        ),
        fix: t({
          description:
            "The personal tutor: in a lesson, the learner asks about the exercise on screen. “The question you're on” means that exercise, so don't write “ask a question about the question”: say “the exercise you're answering” or “where you're stuck”.",
          message: "Ask about the exact question you're on.",
        }),
        pain: t("Searching online gives me answers to other questions."),
      },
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
          "Tell it about your exam, your job or what you find hard, and it keeps that in mind. You can see what it remembers and undo any of it.",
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
    pain: t("I'm stuck, and there's nobody to ask."),
    promise: t({
      description:
        "The personal tutor: in a lesson, the learner asks about the exercise on screen. “The question you're on” means that exercise, so don't write “ask a question about the question”: say “the exercise you're answering” or “where you're stuck”.",
      message: "A personal tutor for the question you're on.",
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
        answer: t("Yes. You see what it remembers, and you can undo any of it."),
        id: "memory",
        question: t("Can I take back what it remembers?"),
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
