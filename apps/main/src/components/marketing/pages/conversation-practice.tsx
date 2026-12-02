import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { CallScene, LanguageDayScene, SlipAndRule } from "../scenes/language-scenes";
import { LevelResult } from "../scenes/plan-scenes";
import { FrozenReply } from "../scenes/real-thing-pains";

export async function getConversationPracticePage(): Promise<MarketingPageContent> {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return {
    art: <FrozenReply />,
    beats: [
      {
        art: <CallScene />,
        body: t(
          "You speak and they answer. Each call has goals to reach, like asking about the deposit, and you can ask for help mid-sentence.",
        ),
        fix: t("Talk out loud with a character."),
        pain: t("Apps never make me actually talk."),
      },
      {
        art: <SlipAndRule />,
        body: t(
          "After the call you see what you said well and the words to practice saying, with your slips marked.",
        ),
        fix: t("Hear what to work on."),
        link: { label: t("How mistake review works"), slug: "mistake-review" },
        pain: t("I don't know how I sound."),
      },
      {
        art: <LanguageDayScene />,
        body: t(
          "The situations come from why you're learning, so you practice the conversations you'll have.",
        ),
        fix: t("Calls that follow your plan."),
        link: { label: t("How language learning works"), slug: "language-learning" },
        pain: t("I practice phrases I'll never need."),
      },
      {
        art: <LevelResult />,
        body: t(
          "Speaking tasks follow the Cambridge, DELE, DELF and Goethe formats, and IELTS and TOEFL practice gives you an estimated band. Speaking practice for exams comes with a subscription.",
        ),
        fix: t("Practice your exam's speaking tasks."),
        pain: t("I have a speaking exam coming up."),
      },
    ],
    description: t(
      "Talk out loud with a character in the situation you'll face, with goals for the call, phrases to use and help mid-sentence. Part of every Zoonk language plan. Start free.",
    ),
    example: goals["language-learning"],
    lead: t(
      "Talk out loud with a character in the situation you'll face. You see what the call is for and phrases to use, and you can ask for help mid-sentence.",
    ),
    pain: t("I freeze when I have to speak."),
    promise: t("Conversation practice, out loud, before the real one."),
    questions: [
      {
        answer: t("Any language your plan teaches."),
        id: "languages",
        question: t("Which languages can I practice?"),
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
        answer: t("Yes. You can type in any conversation."),
        id: "type",
        question: t("Can I type instead of speaking?"),
      },
    ],
    siblings: {
      slugs: ["language-learning", "mistake-review", "spaced-review", "certificates", "study-plan"],
      title: t({
        description:
          "Heading above links to other Zoonk features that go well with this one (such as mock exams or mistake review). It means “what to use alongside it”, not which exams or tools it is compatible with. A short heading, no question mark.",
        message: "What conversation practice works with",
      }),
    },
    title: t("Conversation practice out loud, before the real one | Zoonk"),
  };
}
