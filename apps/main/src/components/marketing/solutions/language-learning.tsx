import { getExampleTargetLanguage } from "@/components/demo/demo-certificate-story";
import { getMorePlans } from "@/components/demo/demo-plans-story";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { DaysPaper, FadingPaper, WordListPaper } from "@zoonk/learn/how-it-works/papers";
import { DAYS_IN_A_ROW } from "@zoonk/learn/how-it-works/speak-picture";
import { WordReturns } from "@zoonk/learn/how-it-works/words-picture";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { PaperSheet, Scene, placeStyle } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { getExtracted } from "next-intl/server";
import { CostSection } from "../cost-section";
import { HeroGoal } from "../hero-goal";
import { getSwitchQuestion } from "../pages/shared-questions";
import { Cast, Piece } from "../poster-art";
import { type SolutionContent } from "../solution-page";
import { getUsualWords } from "../usual-words";

/** "Hello" in the language the page's example learner is learning, never in the page's own. */
const HELLO = { en: "Hello!", es: "¡Hola!" } as const;

async function getLanguageLearningQuestions(): Promise<SolutionContent["questions"]> {
  const [t, switchQuestion] = await Promise.all([getExtracted("marketing"), getSwitchQuestion()]);

  return [
    switchQuestion,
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
  ];
}

async function LanguageHero() {
  const [t, locale, goals, more] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getExampleGoals(),
    getMorePlans("language-learning"),
  ]);

  const goal = goals["language-learning"];
  const target = getExampleTargetLanguage(locale);
  const language = new Intl.DisplayNames([locale], { type: "language" }).of(target) ?? "";

  return (
    <SplitHero
      lead={t("Learn the language you’ll actually use, in the situations you’ll be in.")}
      scene={
        <Scene height={900} phone={680}>
          <p aria-hidden="true" className="st-hello" lang={target}>
            {HELLO[target]}
          </p>
          <Piece
            eager
            alt={t({
              description: "The landlord in the picture is a woman, Emma or Lucía.",
              message:
                "A practice call with a landlord about a flat, and the learner’s turn to speak.",
            })}
            at={[205, 60, 415, 3]}
            layer={3}
            name="call"
            phone={[45, 60, 320, 2]}
          />
          <Cast
            eager
            at={[-20, 470, 240, -6]}
            layer={1}
            name="zu-happy"
            phone={[262, -14, 108, 8]}
          />
        </Scene>
      }
      title={t.rich({
        description:
          "The Language learning page's headline: practicing a conversation before the real one. <em> marks the part on its own line.",
        message: "Speak it before <em>you need it.</em>",
        values: { em },
      })}
      tone="mint"
    >
      <HeroGoal
        choices={[
          goal,
          more[0].goal,
          more[1].goal,
          t({
            description:
              "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”). {language} is a language's name, such as “Spanish”.",
            message: "speak {language} with my in-laws",
            values: { language },
          }),
        ]}
        example={goal}
      />
    </SplitHero>
  );
}

/** Will lessons fit my reason, will I ever speak, can I write it, and I'm not a beginner. */
export async function getLanguageLearningSolution(): Promise<SolutionContent> {
  const [t, goals, questions, usual] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getLanguageLearningQuestions(),
    getUsualWords(),
  ]);

  return {
    also: ["writing-feedback", "mistake-review", "study-reminders", "certificates"],
    closing: t.rich({
      description:
        "The Language learning page's last question, over the box where a visitor types their goal. <em> marks the part on its own line.",
      message: "Who will you <em>talk to first?</em>",
      values: { em },
    }),
    cost: (side) => <CostSection {...side} />,
    description: t(
      "Tell Zoonk why you’re learning a language. It builds a plan around the situations you’ll be in, with conversation practice out loud, pronunciation and reviews timed before you forget. Start free.",
    ),
    example: goals["language-learning"],
    hero: <LanguageHero />,
    ideas: [
      {
        feature: "short-lessons",
        headline: usual.conversation,
        lead: t(
          "Tell us why you’re learning. Lessons put you there: the taxi, the market, the landlord.",
        ),
        scene: (
          <Scene height={740} phone={470}>
            <PaperSheet at={[-20, 90, 380, -6]} phone={[4, 20, 250, -6]}>
              <WordListPaper />
            </PaperSheet>
            <Piece
              alt={t("A taxi driver asks where to go, and you build the reply from word tiles.")}
              at={[170, 230, 420, 3]}
              cut={330}
              layer={3}
              name="lessonDialogue"
              phone={[84, 130, 290, 3]}
            />
          </Scene>
        ),
        tone: "sky",
      },
      {
        feature: "conversation-practice",
        headline: usual.talk,
        lead: t(
          "Call a character and talk it through. Then see what went well, and what to say next time.",
        ),
        scene: (
          <Scene height={900} phone={640}>
            <PaperSheet at={[230, 60, 400, 7]} phone={[120, 14, 262, 7]}>
              <DaysPaper count={DAYS_IN_A_ROW} />
            </PaperSheet>
            <Piece
              alt={t("A practice call about to start, with who you’ll talk to and why.")}
              at={[-20, 150, 350, -5]}
              layer={3}
              name="callIntro"
              phone={[4, 76, 250, -4]}
            />
            <Piece
              alt={t("After a practice call: what the learner said, and a better way to say it.")}
              at={[130, 440, 440, 2]}
              layer={4}
              name="callFeedback"
              phone={[44, 282, 336, 2]}
            />
          </Scene>
        ),
        tone: "blue",
      },
      {
        feature: "spaced-review",
        headline: usual.words,
        lead: t(
          "Get it right and it comes back later each time. Miss it and it comes back sooner.",
        ),
        scene: (
          <Scene height={700} phone={430}>
            <PaperSheet at={[-10, 90, 420, -6]} phone={[4, 20, 270, -6]}>
              <FadingPaper />
            </PaperSheet>
            <div
              aria-hidden="true"
              className="st-piece"
              style={placeStyle({ at: [140, 320, 460, 3], layer: 3, phone: [60, 178, 314, 3] })}
            >
              <WordReturns className="p-[5%]" />
            </div>
          </Scene>
        ),
        tone: "peach",
      },
      {
        feature: "skip-what-you-know",
        headline: usual.basics,
        lead: t("A short test finds what you already know, and your plan skips it."),
        scene: (
          <Scene height={740} phone={480}>
            <Piece
              alt={t("A level result, and the lessons it lets you skip.")}
              at={[90, 120, 460, 3]}
              name="level"
              phone={[30, 30, 330, 3]}
            />
            <Cast at={[-115, 370, 255, -6]} layer={4} name="zu-proud" phone={[-16, 318, 128, -6]} />
          </Scene>
        ),
        tone: "violet",
      },
    ],
    mood: "cheer",
    questions,
    title: t("Language learning for real conversations | Zoonk"),
  };
}
