import "server-only";
import { getExtracted } from "next-intl/server";
import { type DemoLessonStory } from "./demo-exam-lesson";
import { getCustomersLesson } from "./demo-lesson-stories";
import wordOfMouth from "./drawings/word-of-mouth.json";
import { DRAWING_ID, NO_MARKS, sayDrawing } from "./say-drawing";

/** How a business is talked about: each person tells others, round after round. */
export async function getWordOfMouthLesson(): Promise<DemoLessonStory> {
  const [t, { tutor }] = await Promise.all([getExtracted("marketing"), getCustomersLesson()]);

  const say = (name: string, amount: string) => {
    switch (name) {
      case "passOn":
        return amount
          ? t({
              description:
                "On a drawing in a lesson about word of mouth: how many people tell others in turn. Very short.",
              message: "{amount} pass it on",
              values: { amount },
            })
          : t({
              description:
                "Beside buttons 1, 2 and 4 on a drawing in a lesson about word of mouth: how many people tell others in turn. Very short.",
              message: "pass it on",
            });
      case "round":
        return t({
          description:
            "Under a column of people on a drawing in a lesson about word of mouth: the first, second or third round. Very short.",
          message: "round {amount}",
          values: { amount },
        });
      case "send":
        return t({
          description:
            "On a drawing in a lesson about word of mouth, over two people who tell others. Very short.",
          message: "{amount} tell",
          values: { amount },
        });
      case "start":
        return t({
          description:
            "Under the first column of people on a drawing in a lesson about word of mouth. Very short, a noun.",
          message: "start",
        });
      default:
        return name;
    }
  };

  const text = t({
    description:
      "A business lesson about word of mouth, on a public page, over a drawing of people telling others.",
    message:
      "Each person tells 4 others. For every 2 who tell, 4 pass it on. Watch the columns grow.",
  });

  return {
    drawing: sayDrawing(wordOfMouth, say),
    presses: 1,
    steps: [
      {
        content: {
          drawn: {
            ...NO_MARKS,
            after: t({
              description:
                "What a business lesson about word of mouth says once the learner has watched it spread.",
              message:
                "It doubles every round, from 4 people to 32. What counts is how many of them pass it on.",
            }),
            drawing: DRAWING_ID,
            kind: "watch",
            place: 0,
            press: t({
              description: "A button in a lesson about word of mouth: watch it spread. A verb.",
              message: "Let it spread",
            }),
            start: 0,
            text,
            word: t({
              description: "What came out in a lesson about word of mouth, in a word or two.",
              message: "It spreads",
            }),
          },
          text,
          title: t({
            description: "The heading of one screen in a lesson about word of mouth.",
            message: "When people pass it on",
          }),
        },
        kind: "explanation",
      },
    ],
    title: t({
      description: "The title of a business lesson, on a public page.",
      message: "How word of mouth spreads",
    }),
    tutor,
  };
}
