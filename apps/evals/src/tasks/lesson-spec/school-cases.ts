import { type OptionalCountry, type TestCase } from "@/lib/types";
import { type LessonSpecParams } from "@zoonk/ai/tasks/lesson-spec/lesson-spec";
import { listPlannerTemplates } from "@zoonk/core/library/activities/writer-templates";
import { BIG_NUMBERS_LESSON, BIG_NUMBERS_PLACE } from "../_fixtures/big-numbers-lesson";
import { SCHOOL_ITEMS } from "../_fixtures/school-items";
import { SHARING_LESSON_PLACE } from "../_fixtures/sharing-lesson";
import { type LessonSpecExpected } from "./visual-test-cases";

const SCHOOL_EXPECTATIONS = `
  - One lesson, never split, and every part in TEACH_THIS is taught on a screen and practiced on a later one
  - The cases are from the readers' own age: no salaries, bills, contracts or jobs, and nothing that talks down to them
  - Nothing asks the reader about themselves, their family or their home
  - Don't evaluate JSON formatting
`;

/** Lessons for a school's official curriculum, for the two ages they're written for. */
export const SCHOOL_SPEC_CASES: TestCase<LessonSpecExpected, OptionalCountry<LessonSpecParams>>[] =
  [
    {
      expectations: `
        - For children of 8 to 10: one small idea, at most 11 screens, and the child has done something by the third
        - The hook and at least three more screens have a picture that shows the case
        - A case where something worries a child has a grown-up they trust helping
        ${SCHOOL_EXPECTATIONS}
      `,
      id: "school-pt-children-sharing",
      userInput: {
        ...SHARING_LESSON_PLACE,
        activityTemplates: listPlannerTemplates(),
        curriculum: {
          items: [SCHOOL_ITEMS.sharing],
          parts: [{ asks: SCHOOL_ITEMS.sharing.text, code: SCHOOL_ITEMS.sharing.code }],
        },
        lessonCanDo: "Reconhecer o que outros podem descobrir pelas mensagens de um jogo",
        lessonDescription:
          "Mostrar como mensagens de jogos podem revelar informações sobre alguém para outras pessoas.",
        lessonTitle: "Quem pode ver a mensagem?",
        skills: ["Reconhecer consequências de compartilhar informações pessoais"],
      },
    },
    {
      expectations: `
        - For 11 to 14: both ideas of a fraction, a part of a whole and the result of a division, are seen before they're said
        - Every fraction and division is right, and a picture or a drawing of parts matches its numbers
        ${SCHOOL_EXPECTATIONS}
      `,
      id: "school-pt-young-teens-fractions",
      userInput: {
        activityTemplates: listPlannerTemplates(),
        chapterTitle: "Frações em partes, divisões e comparações",
        country: "BR",
        courseTitle: "Matemática, 6º ano",
        curriculum: {
          items: [SCHOOL_ITEMS.fractions],
          parts: [
            {
              asks: "frações associadas às ideias de partes de inteiros",
              code: SCHOOL_ITEMS.fractions.code,
            },
            { asks: "resultado de divisão", code: SCHOOL_ITEMS.fractions.code },
          ],
        },
        language: "pt",
        lessonCanDo: "Representar partes de inteiros e resultados de divisões por frações.",
        lessonDescription:
          "Relacionar frações a partes iguais de uma barra e à divisão de barras entre amigos.",
        lessonTitle: "Quanto cabe para cada um?",
        level: "beginner",
        skills: ["Interpretar frações", "Relacionar frações e divisões"],
        stage: "youngTeens",
      },
    },
    {
      expectations: `
        - For 11 to 14 in the United States: finding the whole from a part and its percent is done by the reader, not only shown
        - The numbers can be done in the head or with a drawing, and every one is right
        ${SCHOOL_EXPECTATIONS}
      `,
      id: "school-en-young-teens-percent",
      userInput: {
        activityTemplates: listPlannerTemplates(),
        chapterTitle: "Percents as rates per 100",
        country: "US",
        courseTitle: "Math, grade 6",
        curriculum: {
          items: [SCHOOL_ITEMS.percent],
          parts: [
            {
              asks: "solve problems involving finding the whole, given a part and the percent",
              code: SCHOOL_ITEMS.percent.code,
            },
          ],
        },
        language: "en",
        lessonCanDo: "Find the whole amount when you know a part and its percent.",
        lessonDescription: "Going from a part and its percent back to the whole amount.",
        lessonTitle: "What was the whole?",
        level: "beginner",
        skills: ["Find the whole from a part and its percent"],
        stage: "youngTeens",
      },
    },
    {
      expectations: `
        - For children of 8 to 10: writing a number is practiced by choosing the right numeral among the ones children really write by mistake
        - No screen asks the reader to type, write or fill in a number: a check is always a choice
        - Every number said in words matches its numeral
        ${SCHOOL_EXPECTATIONS}
      `,
      id: "school-pt-children-write-numbers",
      userInput: {
        ...BIG_NUMBERS_PLACE,
        activityTemplates: listPlannerTemplates(),
        curriculum: BIG_NUMBERS_LESSON.spec.curriculum,
        lessonCanDo: BIG_NUMBERS_LESSON.spec.canDo,
        lessonDescription: BIG_NUMBERS_LESSON.spec.description,
        lessonTitle: BIG_NUMBERS_LESSON.spec.title,
        skills: BIG_NUMBERS_LESSON.spec.skills.map(({ name }) => name),
      },
    },
  ];
