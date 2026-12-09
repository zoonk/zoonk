import { type OptionalCountry, type TestCase } from "@/lib/types";
import { type LessonSpecParams } from "@zoonk/ai/tasks/lesson-spec/lesson-spec";
import { listPlannerTemplates } from "@zoonk/core/library/activities/writer-templates";
import { WRONG_PARAGRAPH_PLAN } from "../lesson-fix/wrong-paragraph-plan";
import { type LessonSpecExpected } from "./visual-test-cases";

const FIRST_READ_EXPECTATIONS = `
  - Someone with no background follows the plan on the first read: the main idea is shown through something they've already done, seen or felt before any rule or definition names it
  - The application asks for one decision about one case: several cases to judge, a verdict on each part of a report, two questions in one or options that combine several answers are the regression (production, Dec 2026)
  - The can-do line says what the learner will do in words they know before the lesson, without the terms it teaches
  - Don't evaluate JSON formatting
`;

/** Production lessons that packed in more than a beginner could follow, planned again from their own inputs. */
export const FIRST_READ_CASES: TestCase<LessonSpecExpected, OptionalCountry<LessonSpecParams>>[] = [
  {
    expectations: `
      - A beginner's lesson on what lift is and which way it points, with at most three new terms. The published lesson opened on "the part of that push at a right angle to the oncoming air" and taught four terms (lift, bank, perpendicular, magnitude)
      - The physics stays right: lift is perpendicular to the oncoming air, not always straight up
      ${FIRST_READ_EXPECTATIONS}
    `,
    id: "first-read-en-lift-on-a-wing",
    origin: "production",
    userInput: {
      activityTemplates: listPlannerTemplates(),
      chapterLessons: [
        {
          canDo: "Identify drag opposite a vehicle’s motion through air.",
          order: "after",
          title: "Aerodynamic drag",
        },
        {
          canDo: "Identify thrust and its direction on aircraft and spacecraft.",
          order: "after",
          title: "Thrust",
        },
        {
          canDo: "Identify weight as a gravitational force.",
          order: "after",
          title: "Weight and gravity",
        },
        {
          canDo: "Represent forces acting on an aircraft.",
          order: "after",
          title: "Free-body diagrams",
        },
        {
          canDo: "Determine whether forces on a vehicle are balanced.",
          order: "after",
          title: "Net force and force balance",
        },
        {
          canDo: "Predict how a net force changes vehicle motion.",
          order: "after",
          title: "Force and acceleration",
        },
        {
          canDo: "Make decisions with this chapter's skills",
          order: "after",
          title: "Challenge: Forces on aerospace vehicles",
        },
      ],
      chapterTitle: "Forces on aerospace vehicles",
      courseTitle: "Aerospace Engineering",
      language: "en",
      lessonCanDo: "Identify lift’s direction and compare its magnitude on flight diagrams.",
      lessonDescription:
        "Lift is a force on a wing perpendicular to the airflow, with a direction and magnitude that affect flight.",
      lessonTitle: "Lift on a wing",
      level: "beginner",
      skills: ["Identify lift on a wing"],
    },
  },
  {
    expectations: `
      - A beginner's lesson with at most three new terms. The published lesson taught missing values, known subtotals, zeros, coded markers, one-summary records and which records go missing, then asked about three of them in its last question
      ${FIRST_READ_EXPECTATIONS}
    `,
    id: "first-read-en-missing-data",
    origin: "production",
    userInput: {
      activityTemplates: listPlannerTemplates(),
      chapterLessons: [
        {
          canDo: "Identify rows, columns, and values in a sales table.",
          order: "before",
          title: "Tabular data",
        },
        {
          canDo: "Identify what one row represents and what counting rows measures",
          order: "before",
          title: "Rows and units of observation",
        },
        {
          canDo: "Distinguish categorical and numerical variables in a sales table",
          order: "before",
          title: "Categorical and numerical variables",
        },
        {
          canDo: "Check whether repeated order numbers indicate duplicate records",
          order: "after",
          title: "Duplicate records",
        },
        {
          canDo: "Flag values that violate plausible ranges",
          order: "after",
          title: "Validity checks",
        },
        {
          canDo: "Make decisions with this chapter's skills",
          order: "after",
          title: "Challenge: Inspecting tabular data",
        },
      ],
      chapterTitle: "Inspecting tabular data",
      courseTitle: "Data analysis",
      language: "en",
      lessonCanDo: "Find missing values and describe their possible effect on summaries",
      lessonDescription:
        "Spot missing sales amounts and customer regions, and explain what incomplete records let you conclude.",
      lessonTitle: "Missing data",
      level: "beginner",
      skills: ["Identify missing values", "Describe missing values' effects on summaries"],
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese, for candidates of the exam in EXAMS
      - Everything the exam asks on this topic is taught: plena, contida and limitada, limitada's princípio institutivo and princípio programático, and that a limited norm already has effects. A plan that leaves one out to be simpler is the regression; more than four new terms go over two lessons, each complete on its own
      - Checks and applications keep the exam's depth and its close confusions
      - No screen names the exam, its board or its notice
      ${FIRST_READ_EXPECTATIONS}
    `,
    id: "first-read-pt-eficacia-normas-exam",
    origin: "production",
    userInput: {
      activityTemplates: listPlannerTemplates(),
      chapterLessons: [
        {
          canDo: "Distinguir regras e princípios constitucionais pelo modo como orientam decisões",
          order: "before",
          title: "Regras e princípios constitucionais",
        },
        {
          canDo: "Identificar efeitos da falta de regulamentação de direitos constitucionais",
          order: "after",
          title: "Omissão legislativa e aplicação constitucional",
        },
        {
          canDo: "Aplicar a unidade da Constituição a um caso simples",
          order: "after",
          title: "Unidade da Constituição",
        },
        {
          canDo: "Aplicar a proporcionalidade na colisão de princípios constitucionais",
          order: "after",
          title: "Proporcionalidade e colisão de princípios",
        },
        {
          canDo: "Avaliar uma interpretação conforme a Constituição",
          order: "after",
          title: "Interpretação conforme a Constituição",
        },
        {
          canDo: "Tomar decisões com as habilidades deste capítulo",
          order: "after",
          title: "Desafio: Aplicação e interpretação das normas constitucionais",
        },
      ],
      chapterTitle: "Aplicação e interpretação das normas constitucionais",
      courseTitle: "Direito Constitucional",
      exams: WRONG_PARAGRAPH_PLAN.exams,
      language: "pt",
      lessonCanDo: "Classificar normas constitucionais por sua eficácia e aplicabilidade",
      lessonDescription:
        "As categorias de eficácia plena, contida e limitada ajudam a avaliar a aplicação de normas constitucionais.",
      lessonTitle: "Eficácia das normas constitucionais",
      level: "beginner",
      skills: ["Classificar a eficácia de normas constitucionais"],
    },
  },
];
