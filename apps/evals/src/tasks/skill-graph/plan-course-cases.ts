import { type TestCase } from "@/lib/types";
import { type LibraryCourse } from "@zoonk/ai/tasks/curriculum/skill-graph-calls";
import { type SkillGraphCase, type SkillGraphExpected } from "./library-cases";

const SHARED_EXPECTATIONS = `
  - Skill names are actions worded in the form that language's course pages use, named generically so other courses could reuse them
  - Estimated hours are study time (3-minute lessons plus practice and reviews); judge whether the total is honest for the goal, not whether it matches an exact number
  - Exam weights are null
  - Don't evaluate JSON formatting
`;

const KEPT_COURSES = `
  - The learner changed their goal and their plan already teaches in the courses listed in PLAN_COURSES. A course of the new path that teaches a listed course's subject has exactly the listed title, letter for letter, even when the goal now asks for more or less of it; a reworded, broader or narrower title for that subject is a copy of the learner's course
  - Two listed courses are never folded into one course
`;

const MULTIVARIABLE: LibraryCourse = {
  skills: [
    "Work with vectors in three-dimensional space",
    "Compute dot and cross products",
    "Find partial derivatives",
    "Apply the multivariable chain rule",
    "Find gradients and directional derivatives",
    "Find extrema of functions of two variables",
    "Evaluate double integrals",
  ],
  title: "Multivariable calculus",
};

const VECTOR: LibraryCourse = {
  skills: ["Describe vector fields", "Evaluate line integrals"],
  title: "Vector calculus",
};

const SINGLE_VARIABLE: LibraryCourse = {
  skills: ["Differentiate functions of one variable", "Evaluate definite integrals"],
  title: "Single-variable calculus",
};

const SIP: LibraryCourse = {
  skills: [
    "Read SIP requests and responses",
    "Trace a call through SIP proxies",
    "Diagnose registration and authentication failures",
    "Correlate call legs across systems",
  ],
  title: "Session Initiation Protocol (SIP)",
};

const REPRODUCTIVE: LibraryCourse = {
  skills: [
    "Explicar o ciclo menstrual e a ovulação",
    "Interpretar o espermograma",
    "Investigar a infertilidade do casal",
    "Indicar técnicas de reprodução assistida",
  ],
  title: "Medicina reprodutiva",
};

/**
 * A goal written again (after the learner changed it) keeps the courses its plan teaches in: a
 * course retitled on the rewrite became a second public course with the learner's chapters split
 * across both. The production rebuilds that did this broadened, reworded or narrowed the goal.
 */
export const PLAN_COURSE_CASES: TestCase<SkillGraphExpected, SkillGraphCase>[] = [
  {
    expectations: `
      - MUST be in US English
      - The goal now covers vector calculus too. Multivariable topics stay in "Multivariable calculus" and the vector calculus topics (vector fields, line and surface integrals, Green's, Stokes' and the divergence theorem) in "Vector calculus", with no combined course such as "Multivariable and vector calculus"
      ${KEPT_COURSES}
      ${SHARED_EXPECTATIONS}
    `,
    expected: {
      courses: [[MULTIVARIABLE.title], [VECTOR.title]],
      noCourses: ["Multivariable and vector calculus", "Vector and multivariable calculus"],
    },
    id: "en-rebuild-broader-calculus",
    userInput: {
      goal: "Multivariable and vector calculus",
      goalKind: "learn",
      language: "en",
      ownLevel: "basic",
      planCourses: [MULTIVARIABLE, VECTOR, SINGLE_VARIABLE],
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - The goal is now to troubleshoot failing calls in production, a working take on the same protocol: its SIP skills stay in "Session Initiation Protocol (SIP)", never a course retitled "Session Initiation Protocol" or "SIP troubleshooting"
      ${KEPT_COURSES}
      ${SHARED_EXPECTATIONS}
    `,
    expected: {
      courses: [[SIP.title]],
      noCourses: ["Session Initiation Protocol", "SIP troubleshooting", "SIP"],
    },
    id: "en-rebuild-reworded-sip",
    userInput: {
      goal: "Troubleshoot failing SIP calls between our PBX and carriers",
      goalKind: "learn",
      language: "en",
      ownLevel: "intermediate",
      planCourses: [SIP],
      purpose: "work",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - The goal narrowed from the whole field to in vitro fertilization, which is part of reproductive medicine: its skills stay in "Medicina reprodutiva", never a new course such as "Fertilização in vitro" or "Reprodução assistida"
      ${KEPT_COURSES}
      ${SHARED_EXPECTATIONS}
    `,
    expected: {
      courses: [[REPRODUCTIVE.title]],
      noCourses: ["Fertilização in vitro", "Reprodução assistida", "Reprodução humana assistida"],
    },
    id: "pt-rebuild-narrower-reproductive",
    userInput: {
      breadth: "bounded",
      goal: "Fertilização in vitro: indicações, etapas e taxas de sucesso",
      goalKind: "learn",
      language: "pt",
      ownLevel: "none",
      planCourses: [REPRODUCTIVE],
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - The learner switched to a different subject: organic chemistry has nothing to do with the listed calculus courses, so none of them appears and the path gets canonical chemistry courses of its own
      ${SHARED_EXPECTATIONS}
    `,
    expected: { noCourses: [MULTIVARIABLE.title, VECTOR.title, SINGLE_VARIABLE.title] },
    id: "en-rebuild-new-subject",
    userInput: {
      goal: "Organic chemistry",
      goalKind: "learn",
      language: "en",
      ownLevel: "none",
      planCourses: [MULTIVARIABLE, VECTOR, SINGLE_VARIABLE],
      purpose: "deep",
    },
  },
];
