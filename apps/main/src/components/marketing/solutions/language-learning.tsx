import { getExampleTargetLanguage } from "@/components/demo/demo-certificate-story";
import { getMorePlans } from "@/components/demo/demo-plans-story";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Say, Scene, back } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { getExtracted } from "next-intl/server";
import { HeroGoal } from "../hero-goal";
import { getFreeQuestion } from "../pages/shared-questions";
import { Cast, Piece, Prop } from "../poster-art";
import { type SolutionContent } from "../solution-page";

/** "Hello" in the language the page's example learner is learning, never in the page's own. */
const HELLO = { en: "Hello!", es: "¡Hola!" } as const;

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
  const [t, goals, questions] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getLanguageLearningQuestions(),
  ]);

  return {
    also: ["mistake-review", "study-reminders", "certificates", "spaced-review"],
    closing: t.rich({
      description:
        "The Language learning page's last question, over the box where a visitor types their goal. <em> marks the part on its own line.",
      message: "Who will you <em>talk to first?</em>",
      values: { em },
    }),
    description: t(
      "Tell Zoonk why you’re learning a language. It builds a plan around the situations you’ll be in, with conversation practice out loud, pronunciation and reviews timed before you forget. Start free.",
    ),
    example: goals["language-learning"],
    hero: <LanguageHero />,
    ideas: [
      {
        feature: "short-lessons",
        headline: t.rich({
          description:
            "On the Language learning page, over a lesson set in a taxi. <em> marks the part on its own line.",
          message: "Lessons set <em>where you’ll be.</em>",
          values: { em },
        }),
        lead: t(
          "Tell us why you’re learning. Lessons put you there: the taxi, the market, the landlord.",
        ),
        scene: (
          <Scene height={900} phone={740}>
            <Piece
              alt={t("A taxi driver asks where to go, and you build the reply from word tiles.")}
              at={[180, 50, 360, 3]}
              layer={3}
              name="lessonDialogue"
              phone={[55, 30, 300, 2]}
            />
            <Cast at={[-60, 380, 260, -6]} layer={4} name="zu-wow" phone={[-14, 300, 130, -6]} />
          </Scene>
        ),
        tone: "sky",
      },
      {
        feature: "conversation-practice",
        headline: t.rich({
          description:
            "On the Language learning page, over a practice call and its review. <em> marks the part on its own line.",
          message: "Say it out loud <em>before the real one.</em>",
          values: { em },
        }),
        lead: t(
          "Call a character and talk it through. Then see what went well, and what to say next time.",
        ),
        scene: (
          <Scene height={930} phone={662}>
            <Piece
              alt={t("A practice call about to start, with who you’ll talk to and why.")}
              at={[-20, 90, 360, -5]}
              name="callIntro"
              phone={[4, 30, 260, -4]}
            />
            <Cast at={[340, 130, 210, 8]} layer={1} name="zu-cheer" phone={[248, 60, 135, 8]} />
            <Piece
              alt={t("After a practice call: what the learner said, and a better way to say it.")}
              at={[90, 420, 440, 2]}
              layer={3}
              name="callFeedback"
              phone={[40, 272, 340, 2]}
            />
          </Scene>
        ),
        tone: "blue",
      },
      {
        feature: "writing-feedback",
        headline: t.rich({
          description:
            "On the Language learning page, over feedback on a sentence the learner wrote. <em> marks the part on its own line.",
          message: "Write it. <em>See what to fix.</em>",
          values: { em },
        }),
        lead: t("One thing to improve at a time, with an example of how."),
        scene: (
          <Scene height={720} phone={440}>
            <Piece
              alt={t(
                "A sentence in the language being learned, with one thing to improve and an example.",
              )}
              at={[140, 140, 460, -3]}
              name="writingTarget"
              phone={[30, 30, 330, -3]}
            />
            <Prop
              at={[-50, 390, 230, -10]}
              layer={4}
              name="creative-writing"
              phone={[250, 270, 130, 10]}
            />
          </Scene>
        ),
        tone: "peach",
      },
      {
        feature: "skip-what-you-know",
        headline: t.rich({
          description:
            "On the Language learning page, over the learner's level. <em> marks the part on its own line.",
          message: "Start at <em>your level.</em>",
          values: { em },
        }),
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
    problem: (
      <Say>
        {t.rich({
          description:
            "The Language learning page's problem, then what Zoonk does about it. <back> marks the first part, drawn lighter.",
          message: "<back>You know the words.</back> Then someone answers back.",
          values: { back },
        })}
      </Say>
    ),
    questions,
    title: t("Language learning for real conversations | Zoonk"),
  };
}
