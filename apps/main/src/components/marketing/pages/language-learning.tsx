import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { ReviewTimeline } from "../scenes/day-scenes";
import { CallScene, LanguageDayScene, SlipAndRule } from "../scenes/language-scenes";
import { getAiLessonsQuestion } from "./shared-questions";

export async function getLanguageLearningPage(): Promise<MarketingPageContent> {
  const [t, goals, aiQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getAiLessonsQuestion(),
  ]);

  const limits = getFreePlanLimits();

  return {
    art: <LanguageDayScene />,
    beats: [
      {
        art: <CallScene />,
        body: t(
          "Talk out loud with a character who plays the landlord, the interviewer or the waiter. You see what the call is for and phrases you can use, and you can ask for help mid-sentence.",
        ),
        fix: t("Practice the conversation before you have it."),
        link: { label: t("How conversation practice works"), slug: "conversation-practice" },
        pain: t("I freeze when I have to speak."),
      },
      {
        art: <SlipAndRule />,
        body: t(
          "Type or say a sentence and we mark the exact word. When the same slip keeps coming back, we show you its rule and give you practice on it.",
        ),
        fix: t("See the slip, and the rule behind it."),
        link: { label: t("How mistake review works"), slug: "mistake-review" },
        pain: t("Nobody tells me what I'm getting wrong."),
      },
      {
        art: <ReviewTimeline />,
        body: t(
          "Get one right and it returns in days, then weeks, then months. Miss it and it's back sooner.",
        ),
        fix: t("Words come back right before you'd forget them."),
        link: { label: t("How spaced review works"), slug: "spaced-review" },
        pain: t("I learn it on Monday. By Friday it's gone."),
      },
    ],
    description: t(
      "Tell Zoonk why you're learning a language. It builds a plan around the situations you'll be in, with conversation practice out loud, pronunciation and reviews timed before you forget. Start free.",
    ),
    example: goals["language-learning"],
    lead: t(
      "Tell us why you're learning: a move, a job, a trip, an exam. Your plan is built around the situations you'll be in, and you practice them out loud.",
    ),
    questions: [
      {
        answer: t(
          "No. You can type in any conversation, and you choose what your plan practices: listening, speaking, writing and new words.",
        ),
        id: "out-loud",
        question: t("Do I have to speak out loud?"),
      },
      {
        answer: t(
          "A free account includes {month} minutes of calls a month, up to {day} a day. More and longer calls come with a subscription.",
          {
            day: String(limits.callMinutesPerDay ?? 0),
            month: String(limits.callMinutesPer30Days ?? 0),
          },
        ),
        id: "free",
        pricing: true,
        question: t("Is conversation practice free?"),
      },
      {
        answer: t(
          "No. A short test at the start finds your level, and you can test out of any part of your plan you already know.",
        ),
        id: "level",
        question: t("I'm not a beginner. Do I start from zero?"),
      },
      {
        answer: t(
          "Choose a country, and your practice calls and the answers to your questions follow how people speak there. Serbian can be read in Cyrillic or Latin letters.",
        ),
        id: "variety",
        question: t("Which Spanish, English or Portuguese will I learn?"),
      },
      {
        answer: t(
          "When you practice saying words or go over your mistakes, one tap tells us you said it right, and it doesn't count against you.",
        ),
        id: "heard-wrong",
        question: t("What if the app hears me wrong?"),
      },
      {
        answer: t(
          "Yes. Speaking tasks follow the formats of the Cambridge, DELE, DELF and Goethe exams, and IELTS and TOEFL speaking practice gives you an estimated band. Speaking practice for exams comes with a subscription.",
        ),
        id: "exam",
        question: t("Can it prepare me for a language exam?"),
      },
      {
        answer: t(
          "Each level you finish earns one. Levels follow the CEFR scale, from A1 to C2, and the certificate isn't an official exam result. Seeing and sharing your certificates comes with a subscription.",
        ),
        id: "certificate",
        question: t("Do I get a certificate?"),
      },
      aiQuestion,
    ],
    siblings: {
      slugs: [
        "conversation-practice",
        "skip-what-you-know",
        "mistake-review",
        "spaced-review",
        "short-lessons",
        "study-plan",
        "certificates",
        "study-reminders",
        "personal-tutor",
      ],
      title: t("Everything your language plan comes with"),
    },
    title: t("Language learning for real conversations | Zoonk"),
  };
}
