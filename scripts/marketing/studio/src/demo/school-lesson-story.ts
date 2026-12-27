import "server-only";
import { getExtracted } from "next-intl/server";
import { type DemoLessonStory, getExamLesson } from "./demo-exam-lesson";

const MIX = { blue: 8, start: 5, yellow: 12 };

/** A student's lesson on ratios: move the yellow until a bigger batch is the same green. */
export async function getPaintLesson(): Promise<DemoLessonStory> {
  const [t, { tutor }] = await Promise.all([getExtracted("schoolDemo"), getExamLesson()]);
  const perCup = MIX.yellow / MIX.blue;

  const prompt = t("Add yellow until each cup of blue has {amount} cups of yellow.", {
    amount: String(perCup),
  });

  return {
    steps: [
      {
        content: {
          check: {
            answer: perCup,
            explanation: t(
              "2 cups of blue take 3 of yellow, so 8 take 12. Both grow by the same number of times.",
            ),
            inputs: [{ name: "yellow", value: MIX.yellow }],
            kind: "numeric",
            output: "each",
            question: prompt,
            tolerance: { kind: "absolute", value: 0.01 },
          },
          fields: {
            outputs: [
              {
                formula: `yellow / ${MIX.blue}`,
                id: "each",
                label: t("Yellow for each cup of blue"),
              },
            ],
            variables: [
              {
                initial: MIX.start,
                label: t("Cups of yellow"),
                max: 16,
                min: 1,
                name: "yellow",
                step: 1,
              },
            ],
          },
          practice: {
            bridge: {
              text: t(
                "A small mix has 2 cups of blue and 3 of yellow. Yours has 8 cups of blue. How much yellow keeps the same green?",
              ),
              title: t("Paint that matches"),
            },
            hints: [
              { text: t("Move the slider to add yellow.") },
              { text: t("8 is four times 2.") },
            ],
          },
          prompt,
          template: "formulaModel",
        },
        kind: "activity",
      },
    ],
    title: t("Paint that matches"),
    tutor,
  };
}

const ANSWER_SIZE = { height: 384, width: 384 };
const QUESTION_SIZE = { height: 427, width: 640 };

const toPicture = (name: string, alt: string) => ({
  alt,
  id: name,
  url: `/school-lesson/${name}.webp`,
});

const toRequest = (alt: string) => ({ alt, prompt: alt });

/** A lesson for a child who doesn't read yet: a voice asks, and the answers are pictures. */
export async function getCookieLesson(): Promise<DemoLessonStory> {
  const [t, { tutor }] = await Promise.all([getExtracted("schoolDemo"), getExamLesson()]);

  const one = t("one cookie");

  const answers = [
    { name: "one", text: one },
    { name: "two", text: t("two cookies") },
    { name: "three", text: t("three cookies") },
  ];

  return {
    steps: [
      {
        content: {
          basis: null,
          heard: {},
          image: toRequest(one),
          options: answers.map(({ name, text }) => ({
            id: name,
            isCorrect: name === "two",
            picture: toRequest(text),
            reason: text,
            text,
          })),
          question: t("Liam has one cookie and gets one more. How many cookies does he have now?"),
        },
        image: { ...QUESTION_SIZE, ...toPicture("cookie", one) },
        kind: "heard",
        optionPictures: Object.fromEntries(
          answers.map(({ name, text }) => [name, { ...ANSWER_SIZE, ...toPicture(name, text) }]),
        ),
        voice: "/school-lesson/question.mp3",
      },
    ],
    title: t("One more"),
    tutor,
  };
}
