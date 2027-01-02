import "server-only";
import { getExtracted } from "next-intl/server";
import { type DemoLessonStory, getExamLesson } from "./demo-exam-lesson";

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
