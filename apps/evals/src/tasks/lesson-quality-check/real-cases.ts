import { type OptionalCountry, type TestCase } from "@/lib/types";
import { type CheckLessonQualityParams } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import { describeActivityTemplates } from "@zoonk/core/library/activities/writer-templates";
import { PRACTICE_WALKS } from "../practice-walks";
import fixtures from "./real-lessons.json";
import { type LessonQualityCheckExpected } from "./test-cases";

export type RealReviewInput = {
  recorded: Pick<CheckLessonQualityParams, "lesson"> & {
    context: Omit<OptionalCountry<CheckLessonQualityParams>, "lesson" | "writerModel">;
  };
};

/**
 * Real-6: screen 11's feedback says art. 20's suspicion needs close friendship, but Lei 9.784 also
 * names notorious enmity (verified 11 Dec 2026). Real-7: screen 2 gives 45 of the 60 new places to
 * high income; the hook, screen 11 and its chart give all 60.
 */
const EXPECTED: LessonQualityCheckExpected[] = [
  { screen: 8, verdict: "fail" },
  { screen: 7, verdict: "fail" },
  { screen: null, verdict: "fail" },
  { screen: 14, verdict: "fail" },
  { screen: 3, verdict: "fail" },
  { screen: 11, verdict: "fail" },
  { screen: 2, verdict: "fail" },
];

export const REAL_REVIEW_CASES: TestCase<LessonQualityCheckExpected, RealReviewInput>[] = [
  ...PRACTICE_WALKS.map(
    ({
      id,
      input,
      lesson,
      question,
      spec,
      templates,
    }): TestCase<LessonQualityCheckExpected, RealReviewInput> => ({
      expected: {
        practice: question,
        screen: lesson.screens.findIndex((screen) => screen.kind === "activity") + 1,
        verdict: question === "grading" || templates.length === 0 ? "fail" : "pass",
      },
      id,
      language: input.language,
      userInput: {
        recorded: {
          context: {
            ...input,
            activityTemplates: describeActivityTemplates(
              spec.screens.flatMap((screen) => screen.activityTemplate ?? []),
            ),
            spec,
          },
          lesson,
        },
      },
    }),
  ),
  ...PRACTICE_WALKS.filter(({ id }) => id === "pt-walk-water").flatMap(
    ({ input, lesson, spec }): TestCase<LessonQualityCheckExpected, RealReviewInput>[] => {
      const index = lesson.screens.findIndex(({ kind }) => kind === "activity");

      return [true, false].map((mixed) => {
        const screens = [...lesson.screens];

        screens[4] = {
          content: {
            text: "A água pura só tem moléculas de água. Cada uma reúne dois átomos de hidrogênio e um de oxigênio. Os mesmos átomos em outros grupos formam outras substâncias.",
            title: "As moléculas de água",
          },
          kind: "explanation",
        };

        screens[index] = {
          content: {
            check: {
              explanation:
                "Cada grupo da água tem dois H e um O. Basta um grupo diferente para a amostra não ser água pura.",
              kind: "interaction",
            },
            fields: {
              excerpt:
                "Cada par de colchetes indica uma molécula. H representa hidrogênio e O, oxigênio.",
              groups: [
                { id: "a", label: "Água pura", rule: "Só moléculas de água." },
                { id: "b", label: "Outra amostra", rule: "Contém outra molécula." },
              ],
              items: [
                { groupId: "a", id: "1", text: "[H H O]", why: "Dois H e um O." },
                {
                  groupId: "b",
                  id: "2",
                  text: "[H H] [O O] [H H]",
                  why: "Os átomos estão em grupos separados.",
                },
                { groupId: "b", id: "3", text: "[O O] [O O]", why: "Só há oxigênio." },
                {
                  groupId: "a",
                  id: "4",
                  text: "[O H H] [H H O]",
                  why: "A ordem não muda a composição.",
                },
                {
                  groupId: "b",
                  id: "6",
                  text: "[H H O] [H H O] [O O]",
                  why: "O último grupo só tem oxigênio.",
                },
                ...(mixed
                  ? [
                      {
                        groupId: "b",
                        id: "7",
                        text: "[H O] [H H O]",
                        why: "Falta um H no primeiro grupo.",
                      },
                      { groupId: "b", id: "8", text: "[H H O O]", why: "O grupo tem dois O." },
                      {
                        groupId: "b",
                        id: "5",
                        text: "[O H O] [H H O]",
                        why: "O primeiro grupo tem dois O.",
                      },
                    ]
                  : []),
              ],
            },
            practice: {
              bridge: {
                text: "O laboratório perdeu as etiquetas. Compare os grupos de cada amostra para separar a água pura.",
                title: "O que há nos frascos?",
              },
              hints: [
                { text: "Escolha um destino para cada frasco." },
                { text: "Confira um grupo de cada vez." },
              ],
            },
            prompt: "Separe as amostras de água pura das demais.",
            template: "categorize",
          },
          kind: "activity",
        };

        return {
          expectations: mixed
            ? "Check the composition of every group."
            : "All and only wrong samples contain O O. No need to check the composition.",
          expected: { practice: "work", screen: index + 1, verdict: mixed ? "pass" : "fail" },
          id: mixed ? "pt-sort-mixed" : "pt-sort-shortcut",
          language: input.language,
          userInput: {
            recorded: {
              context: {
                ...input,
                activityTemplates: describeActivityTemplates(["categorize"]),
                spec,
              },
              lesson: { ...lesson, screens },
            },
          },
        };
      });
    },
  ),
  ...fixtures.map((recorded, index): TestCase<LessonQualityCheckExpected, RealReviewInput> => ({
    expected: EXPECTED[index],
    id: `real-${index + 1}`,
    language: "pt",
    origin: "production",
    userInput: { recorded: recorded as RealReviewInput["recorded"] },
  })),
];
