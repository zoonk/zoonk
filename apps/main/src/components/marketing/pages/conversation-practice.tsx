import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { Scene, back } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { HeroGoal } from "../hero-goal";
import { Cast, Piece } from "../poster-art";
import { getFreeQuestion } from "./shared-questions";

export async function getConversationPracticePage(): Promise<FeaturePageContent> {
  const [t, goals, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getFreeQuestion(),
  ]);

  return {
    closing: goals["language-learning"],
    description: t(
      "Talk out loud with a character in the situations you’ll be in, and get feedback on what you said. Start free.",
    ),
    hero: (
      <CenterHero
        scene={
          <Scene height={720} phone={540} width={1440}>
            <Piece
              eager
              alt={t({
                description: "The landlord in the picture is a woman, Emma or Lucía.",
                message:
                  "A practice call about renting a flat, with the landlord’s name and the situation.",
              })}
              at={[150, 130, 370, -7]}
              name="callIntro"
              phone={null}
            />
            <Cast
              eager
              at={[180, 415, 290, -5]}
              layer={4}
              name="zu-wow"
              phone={[-22, 120, 125, -8]}
            />
            <Piece
              eager
              alt={t("A practice call in progress: both sides of the conversation so far.")}
              at={[525, 50, 390, 0]}
              layer={3}
              name="call"
              phone={[98, 34, 270, 2]}
            />
            <Piece
              eager
              alt={t(
                "After the call: each mistake, with what you said and a better way to say it.",
              )}
              at={[920, 180, 390, 7]}
              layer={4}
              name="callFeedback"
              phone={[6, 340, 230, -6]}
            />
          </Scene>
        }
        title={t.rich({
          description:
            "The Conversation practice page's headline: practice speaking a language out loud before the real conversation. <em> marks the part on its own line.",
          message: "Say it <em>out loud.</em>",
          values: { em },
        })}
        lead={t("Practice the conversation here before you have the real one.")}
        tone="mint"
      >
        <HeroGoal example={goals["language-learning"]} />
      </CenterHero>
    ),
    ideas: [
      {
        headline: t.rich({
          description:
            "On the Conversation practice page: it covers the speaking part of language exams. <em> marks the part on its own line.",
          message: "Your exam’s <em>speaking tasks too.</em>",
          values: { em },
        }),
        id: "exams",
        lead: t(
          "Practice speaking tasks like those on the IELTS and see your estimated band for each criterion.",
        ),
        scene: (
          <Scene height={780} phone={470}>
            <Piece
              alt={t(
                "A speaking task’s result by criterion: fluency, vocabulary, grammar and pronunciation, each with an estimated band.",
              )}
              at={[20, 130, 480, -3]}
              name="callTask"
              phone={[18, 30, 336, -3]}
            />
            <Cast at={[410, 480, 260, 7]} layer={4} name="beep-happy" phone={[232, 305, 145, 7]} />
          </Scene>
        ),
        tone: "blue",
      },
      {
        headline: t.rich({
          description:
            "On the Conversation practice page: practice calls are placed among the lessons. <em> marks the part on its own line.",
          message: "Calls come <em>with your lessons.</em>",
          values: { em },
        }),
        id: "plan",
        lead: t("After a few lessons on a situation, a call puts them to use."),
        scene: (
          <Scene height={820} phone={540}>
            <Piece
              alt={t("A language plan at its practice call, after the lessons that lead to it.")}
              at={[20, 110, 440, -3]}
              name="planCall"
              phone={[14, 30, 312, -2]}
            />
            <Cast at={[420, 540, 220, 7]} layer={4} name="otto-happy" phone={[246, 410, 140, 7]} />
          </Scene>
        ),
        tone: "sky",
      },
    ],
    mood: "cheer",
    questions: [
      {
        answer: t("Yes. You can type in any conversation."),
        id: "type",
        question: t("Can I type instead of speaking?"),
      },
      {
        answer: t("They’re saved, and each one comes back on another day until you get it right."),
        id: "mistakes",
        question: t("What happens to my mistakes after a call?"),
      },
      {
        answer: t(
          "English, Spanish, French, Japanese and more. Tell us where you’ll use the language. You could ask about rent in London or give a taxi driver directions in Mexico City.",
        ),
        id: "languages",
        question: t("Which languages can I practice?"),
      },
      freeQuestion,
    ],
    related: ["writing-feedback", "spaced-review", "certificates", "personal-tutor"],
    statement: t.rich({
      description:
        "The Conversation practice page's problem, then what we do. <back> marks the first sentence, drawn lighter.",
      message:
        "<back>In a real conversation, you have a moment to answer.</back> Practice that moment here first.",
      values: { back },
    }),
    title: t("Conversation practice out loud, before the real one | Zoonk"),
  };
}
