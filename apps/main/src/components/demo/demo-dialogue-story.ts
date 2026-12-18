import "server-only";
import { getAppLocale } from "@/i18n/locale";
import { type ReplyConversation } from "@zoonk/player/preview/preview-replies";
import { getExtracted } from "next-intl/server";
import { getExampleTargetLanguage } from "./demo-certificate-story";
import { type DemoLessonStory } from "./demo-exam-lesson";

/** What the driver and the visitor say in the visitor's example language, and the extra tiles. */
const TAXI = {
  en: {
    arrive: {
      distractors: ["sorry", "bad"],
      otherAnswers: ["Fine, thank you.", "Thank you, that's fine."],
      sentence: "That's fine, thank you.",
    },
    destination: {
      distractors: ["from", "in"],
      otherAnswers: ["The Natural History Museum, please.", "Natural History Museum, please."],
      sentence: "To the Natural History Museum, please.",
    },
    them: {
      arrive: "Sure. Traffic is bad, so about twenty minutes. Is that OK?",
      greet: "Good afternoon! Where can I take you?",
    },
  },
  es: {
    arrive: {
      distractors: ["perdón", "mal"],
      otherAnswers: ["Bien, gracias.", "Gracias, está bien."],
      sentence: "Está bien, gracias.",
    },
    destination: {
      distractors: ["del", "para"],
      otherAnswers: [
        "Museo de Antropología, por favor.",
        "Por favor, al Museo de Antropología.",
        "Por favor, Museo de Antropología.",
      ],
      sentence: "Al Museo de Antropología, por favor.",
    },
    them: {
      arrive: "Claro. Hay mucho tráfico, unos veinte minutos. ¿Le parece bien?",
      greet: "Buenas tardes, ¿a dónde lo llevo?",
    },
  },
} as const;

/** A short conversation with a taxi driver in London or Mexico City, built from tiles turn by turn. */
export async function getDialogueLesson(): Promise<DemoLessonStory> {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);
  const language = getExampleTargetLanguage(locale);
  const spoken = TAXI[language];

  const conversation: ReplyConversation = {
    language: locale,
    partner: t({
      description:
        "Who the learner talks to in an example language lesson's conversation, named like a chat's contact beside a person icon, on a public page.",
      message: "Taxi driver",
    }),
    targetLanguage: language,
    turns: [
      {
        cue:
          language === "es"
            ? t({
                description:
                  "Instruction for a passenger replying to a taxi driver asking for their destination. The passenger must name the museum and say please.",
                message: "Politely ask the driver to take you to the Museum of Anthropology.",
              })
            : t({
                description:
                  "Instruction for a passenger replying to a taxi driver asking for their destination. The passenger must name the museum and say please.",
                message: "Politely ask the driver to take you to the Natural History Museum.",
              }),
        distractors: [...spoken.destination.distractors],
        explanation: t({
          description:
            "Why a reply is right in an example language lesson's conversation with a taxi driver, on a public page.",
          message: "Say where you’re going and please: polite with someone you don’t know.",
        }),
        otherAnswers: [...spoken.destination.otherAnswers],
        sentence: spoken.destination.sentence,
        them: {
          text: spoken.them.greet,
          translation: t({
            description:
              "The translation of what a taxi driver says in an example language lesson on a public page.",
            message: "Good afternoon! Where can I take you?",
          }),
        },
        translation:
          language === "es"
            ? t({
                description:
                  "What the passenger says to the taxi driver to name their destination.",
                message: "To the Museum of Anthropology, please.",
              })
            : t({
                description:
                  "What the passenger says to the taxi driver to name their destination.",
                message: "To the Natural History Museum, please.",
              }),
      },
      {
        cue: t({
          description:
            "What the learner should say next in an example language lesson's conversation with a taxi driver, on a public page.",
          message: "Say that’s fine and thank the driver.",
        }),
        distractors: [...spoken.arrive.distractors],
        explanation: t({
          description:
            "Why a reply is right in an example language lesson's conversation with a taxi driver, on a public page.",
          message: "A short yes and a thank-you is all the driver needs.",
        }),
        otherAnswers: [...spoken.arrive.otherAnswers],
        sentence: spoken.arrive.sentence,
        them: {
          text: spoken.them.arrive,
          translation: t({
            description:
              "The translation of what a taxi driver says in an example language lesson on a public page.",
            message: "Sure. There’s a lot of traffic, so about twenty minutes. Is that OK?",
          }),
        },
        translation: t({
          description:
            "The translation of a reply to a taxi driver in an example language lesson on a public page.",
          message: "That’s fine, thank you.",
        }),
      },
    ],
  };

  return {
    steps: conversation.turns.map((_, turn) => ({ conversation, kind: "reply", turn })),
    targetLanguage: language,
    title: t({
      description: "A lesson's title in an example study plan on a public page.",
      message: "Taking a taxi",
    }),
    tutor: {
      comparison: t({
        description:
          "An example answer from the study buddy beside an example lesson on a public page. Markdown is allowed.",
        message:
          "A comparison: speaking to a driver you’ve just met is like writing a short note to a neighbor. You greet them, say what you need and add *please*. Where it stops matching: when you speak, the greeting changes with the time of day.",
      }),
      deeper: t({
        description:
          "An example answer from the study buddy beside an example lesson on a public page. Markdown is allowed.",
        message:
          "With someone you’ve just met, the polite words do the work your tone can’t: a greeting and *please*. Leave them out and a short answer can sound rude, even when you don’t mean it.",
      }),
      example: t({
        description:
          "An example answer from the study buddy beside an example lesson on a public page. Markdown is allowed.",
        message:
          "At a café it’s the same: greet, say what you’d like, then add *please*. The greeting changes with the time of day, the rest stays.",
      }),
      simpler: t({
        description:
          "An example answer from the study buddy beside an example lesson on a public page. Markdown is allowed.",
        message:
          "With a driver you’ve just met, say hello, say where you’re going and add *please*. That’s polite without sounding stiff.",
      }),
    },
  };
}
