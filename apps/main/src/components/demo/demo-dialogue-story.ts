import "server-only";
import { getAppLocale } from "@/i18n/locale";
import { getExtracted } from "next-intl/server";
import { getExampleTargetLanguage } from "./demo-certificate-story";
import { type DemoLessonStory } from "./demo-exam-lesson";

/** What a character says in the visitor's example language, and the replies to pick from. */
const DIALOGUE = {
  en: {
    replies: {
      blunt: "Natural History Museum.",
      polite: "Good afternoon. To the Natural History Museum, please.",
      slang: "Alright mate, museum, yeah?",
    },
    them: "Good afternoon! Where can I take you?",
  },
  es: {
    replies: {
      blunt: "Museo de Antropología.",
      polite: "Buenas tardes. Al Museo de Antropología, por favor.",
      slang: "Oye, llévame al museo, güey.",
    },
    them: "Buenas tardes, ¿a dónde lo llevo?",
  },
} as const;

/** A short scene to answer the way people there would: a taxi in London or Mexico City. */
export async function getDialogueLesson(): Promise<DemoLessonStory> {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);
  const language = getExampleTargetLanguage(locale);
  const spoken = DIALOGUE[language];

  return {
    steps: [
      {
        content: {
          check: {
            explanation: t({
              description:
                "Why one reply is best in an example language lesson on a public page, where the learner talks to a taxi driver.",
              message:
                "Greet the driver first and say please: it’s polite with someone you don’t know.",
            }),
            kind: "interaction",
          },
          fields: {
            language,
            lines: [
              {
                speaker: "them",
                text: spoken.them,
                translation: t({
                  description:
                    "The translation of what a taxi driver says in an example language lesson on a public page.",
                  message: "Good afternoon! Where can I take you?",
                }),
              },
            ],
            replies: [
              {
                id: "polite",
                isBest: true,
                text: spoken.replies.polite,
                translation: t({
                  description:
                    "The translation of a reply to a taxi driver in an example language lesson on a public page.",
                  message: "Good afternoon. To the museum, please.",
                }),
                why: t({
                  description: "Why a reply works in an example language lesson on a public page.",
                  message: "A greeting, where you’re going, and please.",
                }),
              },
              {
                id: "blunt",
                isBest: false,
                text: spoken.replies.blunt,
                translation: t({
                  description:
                    "The translation of a reply to a taxi driver in an example language lesson on a public page.",
                  message: "The museum.",
                }),
                why: t({
                  description:
                    "Why a reply works less well in an example language lesson on a public page.",
                  message: "Understood, but it sounds abrupt without a greeting.",
                }),
              },
              {
                id: "slang",
                isBest: false,
                text: spoken.replies.slang,
                translation: t({
                  description:
                    "The translation of a reply to a taxi driver in an example language lesson on a public page.",
                  message: "Hey, take me to the museum, buddy.",
                }),
                why: t({
                  description:
                    "Why a reply works less well in an example language lesson on a public page.",
                  message: "Too casual for a driver you just met.",
                }),
              },
            ],
            scene: t({
              description: "Where an example language lesson's scene happens, on a public page.",
              message: "A taxi in the city center",
            }),
          },
          prompt: t({
            description: "The instruction of an example language lesson's scene on a public page.",
            message: "You’re getting into a taxi. How do you answer?",
          }),
          template: "dialogueSimulator",
        },
        kind: "activity",
      },
    ],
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
