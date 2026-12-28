import { type LessonBrief } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-prompt";
import { type ToolLesson, toolLessonSchema } from "@zoonk/ai/tasks/tool-lesson/tool-lesson-schema";

export function toolBrief(attrs: Partial<LessonBrief> = {}): LessonBrief {
  return {
    country: null,
    courseTitle: "JavaScript",
    facts: ["A name keeps one value."],
    goal: "Keep a value",
    language: "en",
    learner: "Anyone",
    level: "beginner",
    made: "tool",
    ownPictures: true,
    practice: { does: "Changes a value and runs it", tool: "codeRunner" },
    title: "Variables",
    ...attrs,
  };
}

const answers = [
  { right: true, text: "3", why: "It's the last one kept." },
  { right: false, text: "2", why: "3 took its place." },
];

function program(attrs: object = {}): object {
  return {
    editableLines: [1],
    expectedOutput: "7",
    language: "javascript",
    mistakes: [],
    solution: "const price = 7;\nconsole.log(price);",
    starterCode: "const price = 6;\nconsole.log(price);",
    ...attrs,
  };
}

/** A lesson that's practiced on programs, `fields` over what the second try is made of. */
export function toolLesson({
  fields,
  ...attrs
}: Partial<ToolLesson> & { fields?: object } = {}): ToolLesson {
  const one = {
    ask: "Make the screen show the new price",
    hints: ["Look at the first line.", "Change what comes after the equals sign."],
    text: "The bread costs more today.",
    why: "The last line shows what's kept.",
  };

  const row = { does: "Keeps a price", name: "Shop" };

  return toolLessonSchema.parse({
    cases: [
      {
        after: "The name was replaced by its value.",
        shows: { code: "const cups = 5;\nconsole.log(cups);", language: "javascript" },
        text: "Watch what the screen shows.",
        title: "It uses the name",
        word: "5",
      },
    ],
    ideas: ["jar", "box", "pencil"].map((icon) => ({
      about: "What it does",
      icon,
      label: "A part",
      text: "It keeps a value.",
    })),
    map: { what: "A name that keeps a value." },
    opening: {
      picture: [
        { icon: "jar", label: "the name" },
        { icon: "box", label: "what's inside" },
      ],
      text: "A **variable** is a name that keeps a value.",
    },
    practice: [
      { ...one, fields: program() },
      { ...one, fields: program(fields) },
    ],
    question: { answers, ask: "What does it show?", text: "It keeps 2, then 3." },
    title: "Variables",
    uses: {
      rows: [
        { ...row, icon: "jar" },
        { ...row, icon: "box", name: "Game" },
      ],
      text: "It keeps what changes.",
      title: "What it's for",
    },
    ...attrs,
  });
}
