import "server-only";
import { getExtracted } from "next-intl/server";
import { type DemoLessonStory, getPercentTutor } from "./demo-exam-lesson";
import average from "./drawings/average.json";
import waves from "./drawings/waves.json";
import { DRAWING_ID, NO_MARKS, sayDrawing } from "./say-drawing";

/** Two equal sounds that cancel each other, once the learner has pressed and watched. */
export async function getWavesLesson(): Promise<DemoLessonStory> {
  const [t, tutor] = await Promise.all([getExtracted("marketing"), getPercentTutor()]);

  const words: Record<string, string> = {
    fullSize: t({
      description:
        "A small button on a drawing of two sound waves in a lesson: sound B is at its full size. Very short.",
      message: "B: full size",
    }),
    later: t({
      description: "On a drawing of two sound waves: how much later one starts. Very short.",
      message: "½ wave later",
    }),
    sizeOfA: t({
      description: "On a drawing of two sound waves: a line as high as sound A. Very short.",
      message: "A’s size",
    }),
    soundA: t({
      description: "The name of a wave on a drawing in a lesson. Very short.",
      message: "sound A",
    }),
    soundB: t({
      description: "The name of a wave on a drawing in a lesson. Very short.",
      message: "sound B",
    }),
    together: t({
      description: "The row where two sound waves are added, on a drawing in a lesson. Very short.",
      message: "together",
    }),
  };

  const text = t({
    description: "A lesson on sound waves, on a public page, over a drawing of two waves.",
    message: "B is as big as A, but it comes half a wave later. Watch the “together” row.",
  });

  return {
    drawing: sayDrawing(waves, (name) => words[name] ?? name),
    presses: 1,
    steps: [
      {
        content: {
          drawn: {
            ...NO_MARKS,
            after: t({
              description:
                "What a lesson on sound waves says once the learner has watched two waves cancel each other.",
              message:
                "Where A pushes the air, B pulls it back just as much. Add them, and nothing is left.",
            }),
            drawing: DRAWING_ID,
            kind: "watch",
            place: 0,
            press: t({
              description: "A button in a lesson on sound waves. A verb.",
              message: "Add the waves",
            }),
            start: 0,
            text,
            word: t({
              description:
                "One word for what came out in a lesson on sound waves: the two sounds cancelled.",
              message: "Silence",
            }),
          },
          text,
          title: t({
            description:
              "The heading of one screen in a lesson on sound waves. B is the second of two sounds.",
            message: "What if B comes a bit later?",
          }),
        },
        kind: "explanation",
      },
    ],
    title: t({
      description: "The title of a lesson on sound waves, on a public page.",
      message: "When waves meet",
    }),
    tutor,
  };
}

const PLACES = { shared: 0, start: 2, target: 3 };

/** Three friends share their stickers: what an average is, watched and then tried. */
export async function getAverageLesson(screen: "try" | "watch"): Promise<DemoLessonStory> {
  const [t, tutor] = await Promise.all([getExtracted("marketing"), getPercentTutor()]);

  const say = (name: string, amount: string) => {
    switch (name) {
      case "average":
        return t({
          description:
            "Beside a line that marks the average, on a drawing in a math lesson. Very short.",
          message: "average",
        });
      case "each":
        return t({
          description:
            "On a drawing in a math lesson, after “18 stickers”: shared by 3 people, how many each one gets. {amount} can be “?”.",
          message: "÷ 3 = {amount} each",
          values: { amount },
        });
      case "had":
        return t({
          description:
            "Under a person's name on a drawing in a math lesson: how many stickers they had before sharing. Very short.",
          message: "had {amount}",
          values: { amount },
        });
      case "has":
        return t({
          description:
            "Under a person's name on a drawing in a math lesson: how many stickers they have. Very short.",
          message: "has {amount}",
          values: { amount },
        });
      case "stickers":
        return t({
          description:
            "On a drawing in a math lesson: how many stickers three friends have in all, the kind collected in an album. Very short.",
          message: "{count, plural, one {# sticker} other {# stickers}}",
          values: { count: Number(amount) },
        });
      case "Ana":
        return t({
          description: "One of three friends on a drawing in a math lesson: a woman's name.",
          message: "Ana",
        });
      case "Ben":
        return t({
          description: "One of three friends on a drawing in a math lesson: a man's name.",
          message: "Ben",
        });
      case "Carla":
        return t({
          description: "One of three friends on a drawing in a math lesson: a woman's name.",
          message: "Carla",
        });
      default:
        return name;
    }
  };

  const share = t({
    description: "A button in a math lesson: three friends share their stickers equally. A verb.",
    message: "Share equally",
  });

  const watch = t({
    description: "A math lesson on averages, on a public page, over a drawing of three piles.",
    message:
      "They put their 18 stickers together and share them equally. Watch the tops of the piles.",
  });

  const turn = t({
    description:
      "A math lesson on averages, on a public page: the learner's turn. Ana, Ben and Carla are friends with a pile of stickers each.",
    message: "Your turn. Ana has 4, Ben has 6, and only Carla’s pile changes.",
  });

  const eachGets = t({
    description:
      "What came out in a math lesson: how many stickers each person gets. {amount} is a number.",
    message: "{amount} each",
    values: { amount: screen === "watch" ? "6" : "8" },
  });

  const reason = t({
    description:
      "What a math lesson on averages says once the learner has watched three friends share their stickers. Ana and Carla are two of them.",
    message:
      "Two of Carla’s stickers went to Ana. 18 shared by 3 people is 6 each, and that’s the average.",
  });

  const title = t({
    description: "The heading of one screen in a math lesson on averages.",
    message: "What if all three share equally?",
  });

  const ask = t({
    description:
      "What to do in a math lesson on averages: Carla is one of three friends with a pile of stickers each.",
    message: "Drag Carla’s pile until everyone gets 8",
  });

  const drawn =
    screen === "watch"
      ? {
          ...NO_MARKS,
          after: reason,
          kind: "watch",
          place: PLACES.shared,
          start: PLACES.shared,
          text: watch,
          word: eachGets,
        }
      : {
          ask,
          kind: "try",
          misses: [],
          moves: ["third"],
          other: { line: turn, word: eachGets },
          start: PLACES.start,
          text: turn,
          works: { line: reason, places: [PLACES.target], word: eachGets },
        };

  return {
    drawing: sayDrawing(average, say),
    presses: screen === "watch" ? 1 : undefined,
    steps: [
      {
        content: {
          drawn: { ...drawn, drawing: DRAWING_ID, press: share },
          text: drawn.text,
          title: screen === "watch" ? title : ask,
        },
        kind: "explanation",
      },
    ],
    title: t({
      description: "The title of a math lesson, on a public page.",
      message: "What an average is",
    }),
    tutor,
  };
}
