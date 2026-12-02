import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { ReviewTimeline } from "../scenes/day-scenes";
import { CallScene, LanguageDayScene, SlipAndRule } from "../scenes/language-scenes";
import { FlashcardsAndQuestion } from "../scenes/solution-pains";
import { getAiLessonsQuestion } from "./shared-questions";

export async function getLanguageLearningPage(): Promise<MarketingPageContent> {
  const [t, goals, aiQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getAiLessonsQuestion(),
  ]);

  return {
    art: <FlashcardsAndQuestion />,
    beats: [
      {
        art: <LanguageDayScene />,
        body: t(
          "Moving for a new life? You learn to rent an apartment and the grammar it needs before the names of zoo animals. A short test finds your level, so you skip what you know.",
        ),
        fix: t("Your plan starts from why you're learning."),
        link: { label: t("How the short test works"), slug: "skip-what-you-know" },
        pain: t("I learn words I'll never use."),
      },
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
    pain: t("I know the words. Then someone talks to me."),
    promise: t("Language learning for the conversations you'll have."),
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
          "A free account includes a couple of minutes of conversation a day. Longer conversations come with a subscription.",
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
          "Yes. Speaking tasks follow the formats of the Cambridge, DELE, DELF and Goethe exams, and IELTS and TOEFL speaking practice gives you an estimated band. Speaking practice for exams comes with a subscription.",
        ),
        id: "exam",
        question: t("Can it prepare me for a language exam?"),
      },
      {
        answer: t(
          "Each level you finish earns one. Levels follow the CEFR scale, from A1 to C2, and the certificate isn't an official exam result. Opening your certificates comes with a subscription.",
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
