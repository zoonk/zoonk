import { getExampleTargetLanguage } from "@/components/demo/demo-certificate-story";
import { getMorePlans } from "@/components/demo/demo-plans-story";
import { getAppLocale } from "@/i18n/locale";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { em } from "../index-hero";
import { getFreeQuestion } from "../pages/shared-questions";
import { Plate, Said, Scene, Stem } from "../site-pieces";
import { type SolutionContent, ink } from "../solution-page";

/** The three questions a visitor asks first, the first one open. */
async function getLanguageLearningQuestions(): Promise<SolutionContent["questions"]> {
  const [t, freeQuestion] = await Promise.all([getExtracted("marketing"), getFreeQuestion()]);

  return [
    {
      answer: t(
        "No. You can type in any conversation, and you choose what your plan practices: listening, speaking, writing and new words.",
      ),
      id: "out-loud",
      question: t("Do I have to speak out loud?"),
    },
    {
      answer: t(
        "No. A short test at the start finds your level, and you can test out of any part of your plan you already know.",
      ),
      id: "level",
      question: t("I’m not a beginner. Do I start from zero?"),
    },
    freeQuestion,
  ];
}

/** Will lessons fit my reason, will I ever speak, can I write it, and I'm not a beginner. */
export async function getLanguageLearningSolution(): Promise<SolutionContent> {
  const [t, locale, goals, more, questions] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getExampleGoals(),
    getMorePlans("language-learning"),
    getLanguageLearningQuestions(),
  ]);

  const goal = goals["language-learning"];

  const language =
    new Intl.DisplayNames([locale], { type: "language" }).of(getExampleTargetLanguage(locale)) ??
    "";

  return {
    also: {
      cells: [
        {
          alt: t("A certificate of completion for a language level, with the learner’s name."),
          center: true,
          feature: "certificates",
          plate: "languageCertificate",
          what: t("One for each level you finish"),
        },
        {
          alt: t("An email reminder set for the time you picked."),
          center: true,
          feature: "study-reminders",
          plate: "remindersWide",
          what: t("An email at the time you pick"),
        },
      ],
      span: "half",
    },
    description: t(
      "Tell Zoonk why you’re learning a language. It builds a plan around the situations you’ll be in, with conversation practice out loud, pronunciation and reviews timed before you forget. Start free.",
    ),
    examples: [
      goal,
      more[0].goal,
      more[1].goal,
      t({
        description:
          "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”). {language} is a language's name, such as “Spanish”.",
        message: "speak {language} with my in-laws",
        values: { language },
      }),
    ],
    ideas: [
      {
        feature: "short-lessons",
        headline: t("Lessons set where you’ll be."),
        label: t({
          description: "An idea's label on the Language learning page.",
          message: "The situations",
        }),
        lead: t(
          "Tell us why you’re learning. Lessons put you in those situations and show what people there would say.",
        ),
        scene: (
          <Scene>
            <Said lead={t("I want to")} words={goal} />
            <Stem />
            <Plate
              alt={t("A taxi driver asks where to go, and you build the reply from word tiles.")}
              name="languageDialogue"
            />
          </Scene>
        ),
      },
      {
        feature: "conversation-practice",
        headline: t("Say it out loud before the real one."),
        label: t({
          description: "An idea's label on the Language learning page.",
          message: "The conversation",
        }),
        lead: t(
          "Call a character and talk through the situation. Then see what went well and which words to say again.",
        ),
        scene: (
          <Scene>
            <Plate
              alt={t(
                "After a practice call about renting a flat: what went well, and the phrases said well.",
              )}
              name="languageFeedback"
            />
          </Scene>
        ),
      },
      {
        feature: "writing-feedback",
        headline: t("Write it, and see what to fix next."),
        label: t({
          description: "An idea's label on the Language learning page.",
          message: "The writing",
        }),
        lead: t(
          "Write in the language you’re learning and get one thing to improve, with an example of how.",
        ),
        scene: (
          <Scene>
            <Plate
              alt={t(
                "A sentence in the language being learned, with one thing to improve and an example.",
              )}
              name="languageWriting"
            />
          </Scene>
        ),
      },
      {
        feature: "skip-what-you-know",
        headline: t("Start at your level, not at lesson one."),
        label: t({
          description: "An idea's label on the Language learning page.",
          message: "Your level",
        }),
        lead: t("A short test finds what you already know, and your plan skips it."),
        scene: (
          <Scene>
            <Plate
              alt={t("A level result, and the lessons it lets you skip.")}
              name="languageLevel"
            />
          </Scene>
        ),
      },
    ],
    mood: "cheer",
    promise: t.rich({
      description:
        "The Language learning page's headline. <em> marks the highlighted phrase, drawn in the accent color.",
      message: "Learn the language <em>you’ll actually use.</em>",
      values: { em },
    }),
    questions,
    statement: t.rich({
      description:
        "The Language learning page's statement. <ink> marks the two sentences drawn in full ink; the middle one is drawn faint.",
      message:
        "<ink>You know the words. Then someone answers back.</ink> Picking the right answer on a screen isn’t the same as holding a conversation. <ink>We start there.</ink>",
      values: { ink },
    }),
    title: t("Language learning for real conversations | Zoonk"),
  };
}
