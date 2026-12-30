import { describe, expect, it } from "vitest";
import { type RawCourseOutline, normalizeCourseOutline } from "./normalize-course-outline";

type RawChapter = RawCourseOutline["chapters"][number];
type RawLesson = RawChapter["lessons"][number];

function rawLesson(overrides: Partial<RawLesson> = {}): RawLesson {
  return {
    canDo: " Calculate a discount ",
    description: " Percent off a price. ",
    estimatedMinutes: 3,
    skills: ["Calculate a percentage"],
    title: " Percentages ",
    ...overrides,
  };
}

function rawChapter(overrides: Partial<RawChapter> = {}): RawChapter {
  return {
    description: " Parts of a whole. ",
    lessons: [rawLesson()],
    objectives: [" Compare prices ", ""],
    skillKeys: [],
    title: " Fractions and percentages ",
    tools: [],
    ...overrides,
  };
}

describe(normalizeCourseOutline, () => {
  it("trims text and drops empty objectives, lessons and chapters", () => {
    const outline = normalizeCourseOutline({
      level: "beginner",
      raw: {
        chapters: [
          rawChapter({ lessons: [rawLesson(), rawLesson({ title: "  " })] }),
          rawChapter({ lessons: [rawLesson({ title: "" })], title: "Only empty lessons" }),
          rawChapter({ title: " " }),
        ],
      },
      requiredSkillKeys: [],
    });

    expect(outline).toStrictEqual({
      chapters: [
        {
          description: "Parts of a whole.",
          lessons: [
            {
              canDo: "Calculate a discount",
              description: "Percent off a price.",
              estimatedMinutes: 3,
              skills: ["Calculate a percentage"],
              title: "Percentages",
            },
          ],
          objectives: ["Compare prices"],
          skillKeys: [],
          title: "Fractions and percentages",
          tools: [],
        },
      ],
      uncoveredSkillKeys: [],
    });
  });

  it("keeps a chapter's scene once when its lessons list it too, and a lesson with only its title", () => {
    const scene = {
      canDo: "Order a drink",
      description: "At the counter.",
      title: "Order a drink",
    };

    const { chapters } = normalizeCourseOutline({
      level: "beginner",
      raw: {
        chapters: [
          rawChapter({
            lessons: [rawLesson({ title: "Ask for a coffee" }), rawLesson(scene)],
            scene,
          }),
          rawChapter({ lessons: [rawLesson({ ...scene, canDo: "Name a drink" })], scene }),
        ],
      },
      requiredSkillKeys: [],
    });

    expect(
      chapters.map((chapter) => chapter.lessons.map((lesson) => [lesson.canDo, lesson.scene])),
    ).toStrictEqual([
      [
        ["Calculate a discount", undefined],
        ["Order a drink", true],
      ],
      [
        ["Name a drink", undefined],
        ["Order a drink", true],
      ],
    ]);
  });

  it("takes em dashes and Markdown marks out of what learners read, and drops unfinished titles", () => {
    const outline = normalizeCourseOutline({
      level: "beginner",
      raw: {
        chapters: [
          rawChapter({
            description: "O que a IA pode — e não pode — concluir.",
            lessons: [
              rawLesson({ canDo: "Ler — e explicar", title: "**Porcentagens** simples" }),
              rawLesson({ title: "[Inserir título]" }),
            ],
            objectives: ["Comparar _preços_ — e decidir"],
            title: "Frações — e porcentagens",
          }),
          rawChapter({ title: "TODO" }),
        ],
      },
      requiredSkillKeys: [],
    });

    expect(outline.chapters).toHaveLength(1);

    expect(outline.chapters[0]).toMatchObject({
      description: "O que a IA pode, e não pode, concluir.",
      lessons: [{ canDo: "Ler, e explicar", title: "Porcentagens simples" }],
      objectives: ["Comparar preços, e decidir"],
      title: "Frações, e porcentagens",
    });
  });

  it("keeps one entry per tool, essential when any of its entries is", () => {
    const outline = normalizeCourseOutline({
      level: "beginner",
      raw: {
        chapters: [
          rawChapter({
            tools: [
              { essential: false, name: " Spreadsheet (Google Sheets or Excel) " },
              { essential: false, name: "Python" },
              { essential: true, name: "spreadsheet (google sheets or excel)" },
              { essential: true, name: "  " },
              { essential: false, name: "A terminal" },
              { essential: false, name: "A code editor (VS Code)" },
              { essential: false, name: "R" },
            ],
          }),
        ],
      },
      requiredSkillKeys: [],
    });

    expect(outline.chapters[0]?.tools).toStrictEqual([
      { essential: true, name: "Spreadsheet (Google Sheets or Excel)" },
      { essential: false, name: "Python" },
      { essential: false, name: "A terminal" },
      { essential: false, name: "A code editor (VS Code)" },
    ]);
  });

  it("keeps lesson minutes inside the lesson size rules", () => {
    const outline = normalizeCourseOutline({
      level: "advanced",
      raw: {
        chapters: [
          rawChapter({
            lessons: [
              rawLesson({ estimatedMinutes: 1 }),
              rawLesson({ estimatedMinutes: 9 }),
              rawLesson({ estimatedMinutes: 9, skills: ["Derive a formula", "Apply it"] }),
              rawLesson({ estimatedMinutes: 3.6 }),
            ],
          }),
        ],
      },
      requiredSkillKeys: [],
    });

    expect(outline.chapters[0]?.lessons.map((lesson) => lesson.estimatedMinutes)).toStrictEqual([
      2, 6, 5, 4,
    ]);
  });

  it("removes repeated skills that only differ in case or accents", () => {
    const outline = normalizeCourseOutline({
      level: "beginner",
      raw: {
        chapters: [
          rawChapter({
            lessons: [
              rawLesson({ skills: ["Calcular média", " calcular media", "", "Ler um gráfico"] }),
            ],
          }),
        ],
      },
      requiredSkillKeys: [],
    });

    expect(outline.chapters[0]?.lessons[0]?.skills).toStrictEqual([
      "Calcular média",
      "Ler um gráfico",
    ]);
  });

  it("keeps only required skill keys and reports required skills no chapter teaches", () => {
    const outline = normalizeCourseOutline({
      level: "beginner",
      raw: {
        chapters: [
          rawChapter({ skillKeys: ["fractions", "invented", "fractions"] }),
          rawChapter({ skillKeys: ["equations"], title: "Linear equations" }),
        ],
      },
      requiredSkillKeys: ["fractions", "equations", "vectors"],
    });

    expect(outline.chapters.map((chapter) => chapter.skillKeys)).toStrictEqual([
      ["fractions"],
      ["equations"],
    ]);

    expect(outline.uncoveredSkillKeys).toStrictEqual(["vectors"]);
  });

  it("names a reading lesson the model left out after its own chapter, never the one before", () => {
    const { chapters } = normalizeCourseOutline({
      level: "beginner",
      raw: {
        chapters: [
          rawChapter({
            reading: { canDo: "", description: "", title: "Read a drink order" },
            title: "Order a drink",
          }),
          rawChapter({ reading: null, title: "Find a restroom" }),
        ],
      },
      readingChapters: 2,
      requiredSkillKeys: [],
    });

    expect(chapters.map(({ lessons }) => lessons.at(-1)?.title)).toStrictEqual([
      "Read a drink order",
      "Find a restroom",
    ]);
  });
});
