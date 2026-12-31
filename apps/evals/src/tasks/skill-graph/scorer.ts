import { isAboveBand } from "@/lib/course-levels";
import { type SituationCheck, checkSituations } from "@/lib/language-course-checks";
import { type CodeCheckResult, type TaskCodeChecks } from "@/lib/types";
import { includesAny, usesAny } from "@/lib/words";
import {
  buildsBoundedPath,
  getGraphCourseLevel,
} from "@zoonk/ai/tasks/curriculum/_utils/bounded-path";
import {
  type SkillGraphProblem,
  findSkillGraphProblems,
} from "@zoonk/ai/tasks/curriculum/_utils/skill-graph-checks";
import {
  type ExamOutline,
  canBuildOn,
  findUncoveredTopics,
} from "@zoonk/ai/tasks/curriculum/exam-outline";
import { type generateSkillGraph } from "@zoonk/ai/tasks/curriculum/skill-graph";
import { findMissingLanguageBands } from "@zoonk/core/language/aims/language-bands";
import { mixSubjects } from "@zoonk/core/plans/path/chapter-order";
import { parsePlanGraph, parsePlanSettings } from "@zoonk/core/plans/path/plan-state";
import { normalizeString } from "@zoonk/utils/string";
import { type SkillGraphCase, type SkillGraphExpected } from "./library-cases";

type SkillGraphResult = Awaited<ReturnType<typeof generateSkillGraph>>;

export type SkillGraphOutput = SkillGraphResult["data"] &
  Partial<Pick<SkillGraphResult, "repaired">>;

type GraphCheck =
  | Exclude<SkillGraphProblem["code"], "emDash" | "markdown" | "placeholder">
  | "lateOutcome"
  | "uncoveredTopic"
  | "writing";

const CHECKS: readonly GraphCheck[] = [
  "cycle",
  "deepChain",
  "textbookChain",
  "offNoticeFirst",
  "nearDuplicate",
  "pastCourseLevel",
  "uncoveredTopic",
  "writing",
];

/** Only a bounded goal's graph marks supporting skills and answers its ask in round 1. */
const BOUNDED_CHECKS: readonly GraphCheck[] = ["lateOutcome", "orphanSupport"];

const CHECK_CRITERIA: Record<GraphCheck, string> = {
  cycle: "orderAndPrerequisites",
  deepChain: "orderAndPrerequisites",
  lateOutcome: "orderAndPrerequisites",
  nearDuplicate: "noFiller",
  offNoticeFirst: "goalFit",
  orphanSupport: "noFiller",
  pastCourseLevel: "goalFit",
  textbookChain: "orderAndPrerequisites",
  uncoveredTopic: "coverage",
  writing: "goalFit",
};

function toCheck(code: SkillGraphProblem["code"]): GraphCheck {
  return code === "emDash" || code === "markdown" || code === "placeholder" ? "writing" : code;
}

type ExpectedCheck = { criterion: string; problem: string | null };

function checkWrittenOptions({
  graph,
  outline,
  section,
}: {
  graph: SkillGraphOutput;
  outline: ExamOutline;
  section: string;
}): ExpectedCheck[] {
  const options = outline.subjects.filter(({ choiceGroup }) => choiceGroup).map(({ name }) => name);

  const written = graph.skills.filter(
    (skill) => skill.area === section && skill.topics.length === 0,
  );

  const byNamedOption = Map.groupBy(written, (skill) =>
    options.find((option) => includesAny(skill.name, [option])),
  );

  const placement = [...options, undefined].map((option) => {
    const skills = byNamedOption.get(option) ?? [];

    if (skills.length === 0) {
      return {
        criterion: "coverage",
        problem: `No topicless skill in "${section}" for ${option ?? "the common task"}.`,
      };
    }

    const mismatches = skills
      .filter((skill) => (skill.subject ?? undefined) !== option)
      .map(
        (skill) =>
          `"${skill.name}" has subject ${JSON.stringify(skill.subject ?? null)}; expected ${JSON.stringify(option ?? null)}.`,
      );

    return { criterion: "coverage", problem: mismatches.join(" ") || null };
  });

  const subjects = new Map(graph.skills.map((skill) => [skill.key, skill.subject ?? skill.area]));

  const invalidLinks = graph.skills.flatMap((skill) =>
    skill.prerequisites
      .filter(
        (key) =>
          !canBuildOn({
            area: skill.subject ?? skill.area ?? "",
            outline,
            prerequisiteArea: subjects.get(key) ?? "",
          }),
      )
      .map((key) => `"${skill.name}" requires "${key}" from another option.`),
  );

  return [
    ...placement,
    { criterion: "orderAndPrerequisites", problem: invalidLinks.join(" ") || null },
  ];
}

const DOMAIN_SHARE_TOLERANCE_POINTS = 5;

function checkDomainShares({
  graph,
  outline,
}: {
  graph: SkillGraphOutput;
  outline: ExamOutline;
}): ExpectedCheck[] {
  return outline.subjects.flatMap(({ name, topicGroups = [] }) => {
    if (topicGroups.length === 0) {
      return [];
    }

    const skills = graph.skills.filter((skill) => skill.area === name);
    const total = skills.reduce((sum, skill) => sum + skill.estimatedLessons, 0);

    const byDomain = Map.groupBy(skills, ({ topics }) => {
      const counts = topicGroups.map(
        (group) => topics.filter((topic) => group.topics.includes(topic)).length,
      );

      const most = Math.max(0, ...counts);
      return most > 0 ? topicGroups[counts.indexOf(most)] : undefined;
    });

    return topicGroups.map((group) => {
      const lessons = (byDomain.get(group) ?? []).reduce(
        (sum, skill) => sum + skill.estimatedLessons,
        0,
      );

      const percent = total > 0 ? (lessons * 100) / total : 0;
      const targetPercent = group.share * 100;

      return {
        criterion: "coverage",
        problem:
          lessons === 0 || Math.abs(percent - targetPercent) > DOMAIN_SHARE_TOLERANCE_POINTS
            ? `"${group.name}" has ${lessons}/${total} of "${name}" lessons (${percent.toFixed(1)}%; target ${targetPercent}%).`
            : null,
      };
    });
  });
}

function checkCoursePlacement({
  accepted,
  area,
  graph,
}: {
  accepted: string[];
  area: string;
  graph: SkillGraphOutput;
}): ExpectedCheck {
  const titles = new Set(accepted.map((title) => normalizeString(title)));

  const keys = new Set(
    graph.courses
      .filter((course) => titles.has(normalizeString(course.title)))
      .map((course) => course.key),
  );

  const skills = graph.skills.filter((skill) => skill.area === area);

  return {
    criterion: "coverage",
    problem:
      skills.length > 0 && skills.every((skill) => keys.has(skill.course))
        ? null
        : `Skills in "${area}" must be taught in ${accepted.map((title) => `"${title}"`).join(" or ")}.`,
  };
}

function checkReuse({
  expected,
  graph,
}: {
  expected: SkillGraphExpected;
  graph: SkillGraphOutput;
}): ExpectedCheck[] {
  const reused = new Set(graph.skills.flatMap((skill) => skill.libraryId ?? []));
  const missed = (expected.reuse ?? []).filter((id) => !reused.has(id));
  const wrong = (expected.noReuse ?? []).filter((id) => reused.has(id));

  return [
    ...(expected.reuse
      ? [
          {
            criterion: "noFiller",
            problem: missed.length > 0 ? `Library skills not reused: ${missed.join(", ")}.` : null,
          },
        ]
      : []),
    ...(expected.noReuse
      ? [
          {
            criterion: "goalFit",
            problem:
              wrong.length > 0
                ? `Library skills reused for another law: ${wrong.join(", ")}.`
                : null,
          },
        ]
      : []),
  ];
}

/** Each discipline a notice subject combines has its own course, under one of its catalog titles. */
function checkCourses({
  expected,
  graph,
}: {
  expected: SkillGraphExpected;
  graph: SkillGraphOutput;
}): ExpectedCheck[] {
  const titles = new Set(graph.courses.map((course) => normalizeString(course.title)));

  return [
    ...(expected.courses ?? []).map((accepted) => ({
      criterion: "coverage",
      problem: accepted.some((title) => titles.has(normalizeString(title)))
        ? null
        : `No course titled ${accepted.map((title) => `"${title}"`).join(" or ")}.`,
    })),
    ...(expected.noCourses ?? []).map((title) => ({
      criterion: "goalFit",
      problem: titles.has(normalizeString(title)) ? `Unexpected course titled "${title}".` : null,
    })),
    ...Object.entries(expected.coursesByArea ?? {}).map(([area, accepted]) =>
      checkCoursePlacement({ accepted, area, graph }),
    ),
  ];
}

const ASK_WITHIN_LESSONS = 20;

function isAskSkill({
  skill,
  terms,
}: {
  skill: SkillGraphOutput["skills"][number];
  terms: readonly string[][];
}): boolean {
  return hasTerms({ terms, text: `${skill.name} ${skill.description}` });
}

function hasTerms({ terms, text }: { terms: readonly string[][]; text: string }): boolean {
  return terms.every((group) => includesAny(text, group));
}

function checkAsk({
  ask,
  graph,
}: {
  ask: NonNullable<SkillGraphExpected["ask"]>;
  graph: SkillGraphOutput;
}): ExpectedCheck {
  const askAt = graph.skills.findIndex((skill) => isAskSkill({ skill, terms: ask.terms }));
  const within = ask.withinLessons ?? ASK_WITHIN_LESSONS;

  if (askAt === -1) {
    return { criterion: "orderAndPrerequisites", problem: "No skill names what the goal asks." };
  }

  const lessonsBefore = countLessonsBefore({ graph, index: askAt });

  return {
    criterion: "orderAndPrerequisites",
    problem:
      lessonsBefore > within
        ? `What the goal asks first appears after ${lessonsBefore} lessons (skill ${askAt + 1}, "${graph.skills[askAt]?.name}"); expected within ${within}.`
        : null,
  };
}

function countLessonsBefore({ graph, index }: { graph: SkillGraphOutput; index: number }): number {
  return graph.skills.slice(0, index).reduce((total, skill) => total + skill.estimatedLessons, 0);
}

/** A practitioner works a whole case of what they asked in their first lessons, not after its parts. */
function checkOutcomeStart({
  graph,
  within,
}: {
  graph: SkillGraphOutput;
  within: number;
}): ExpectedCheck {
  const outcomeAt = graph.skills.findIndex((skill) => skill.outcome);

  if (outcomeAt === -1) {
    return { criterion: "orderAndPrerequisites", problem: "No skill works a whole case." };
  }

  const lessonsBefore = countLessonsBefore({ graph, index: outcomeAt });

  return {
    criterion: "orderAndPrerequisites",
    problem:
      lessonsBefore > within
        ? `The first whole case starts after ${lessonsBefore} lessons (skill ${outcomeAt + 1}, "${graph.skills[outcomeAt]?.name}"); expected within ${within}.`
        : null,
  };
}

function checkNoSkillTerms({
  graph,
  terms,
}: {
  graph: SkillGraphOutput;
  terms: readonly string[];
}): ExpectedCheck {
  const found = graph.skills.filter((skill) =>
    usesAny(`${skill.name} ${skill.description}`, terms),
  );

  return {
    criterion: "noFiller",
    problem:
      found.length > 0
        ? `Skills the goal doesn't need: ${found.map((skill) => `"${skill.name}"`).join(", ")}.`
        : null,
  };
}

function checkPractitionerCourse({
  expected,
  graph,
}: {
  expected: boolean;
  graph: SkillGraphOutput;
}): ExpectedCheck {
  const practitioner = graph.courses.filter((course) => course.practitioner);

  if (expected) {
    return {
      criterion: "goalFit",
      problem: practitioner.length === 0 ? "No course is written for practitioners." : null,
    };
  }

  return {
    criterion: "goalFit",
    problem:
      practitioner.length > 0
        ? `Courses written for practitioners on a general path: ${practitioner.map((course) => course.title).join(", ")}.`
        : null,
  };
}

function checkSeparateSubjects({
  expected,
  graph,
}: {
  expected: boolean;
  graph: SkillGraphOutput;
}): ExpectedCheck {
  const mixed = mixSubjects({
    graph: parsePlanGraph({
      skills: graph.skills.map((skill) => ({
        area: skill.area,
        lessons: skill.estimatedLessons,
        name: skill.name,
        outcome: skill.outcome,
        round: skill.phase - 1,
        skillId: skill.key,
      })),
    }),
    prerequisites: new Map(graph.skills.map((skill) => [skill.key, skill.prerequisites])),
    settings: parsePlanSettings({}),
  });

  const problem = expected
    ? "The areas build on each other, so the plan teaches one subject to its end before the next."
    : "The areas don't build on each other, so the plan mixes the parts of one subject.";

  return {
    criterion: "orderAndPrerequisites",
    problem: (mixed !== null) === expected ? null : problem,
  };
}

/** A learner reaches what they asked in their first sessions, in a path the goal's size and shape. */
function checkShape({
  expected,
  graph,
}: {
  expected: SkillGraphExpected;
  graph: SkillGraphOutput;
}): ExpectedCheck[] {
  const {
    ask,
    maxHours,
    maxPhaseOneLessons,
    minHours,
    noSkillTerms,
    outcomeWithinLessons,
    practitionerCourse,
    separateSubjects,
  } = expected;

  const hours = graph.estimatedHours;

  const phaseOneLessons = graph.skills
    .filter((skill) => skill.phase === 1)
    .reduce((total, skill) => total + skill.estimatedLessons, 0);

  return [
    ...(ask ? [checkAsk({ ask, graph })] : []),
    ...(outcomeWithinLessons === undefined
      ? []
      : [checkOutcomeStart({ graph, within: outcomeWithinLessons })]),
    ...(noSkillTerms ? [checkNoSkillTerms({ graph, terms: noSkillTerms })] : []),
    ...(practitionerCourse === undefined
      ? []
      : [checkPractitionerCourse({ expected: practitionerCourse, graph })]),
    ...(separateSubjects === undefined
      ? []
      : [checkSeparateSubjects({ expected: separateSubjects, graph })]),
    ...(maxHours === undefined
      ? []
      : [
          {
            criterion: "granularity",
            problem:
              hours > maxHours
                ? `${hours} hours for a narrow goal; expected at most ${maxHours}.`
                : null,
          },
        ]),
    ...(maxPhaseOneLessons === undefined
      ? []
      : [
          {
            criterion: "granularity",
            problem:
              phaseOneLessons > maxPhaseOneLessons
                ? `${phaseOneLessons} lessons in the first phase; expected at most ${maxPhaseOneLessons}.`
                : null,
          },
        ]),
    ...(minHours === undefined
      ? []
      : [
          {
            criterion: "granularity",
            problem:
              hours < minHours
                ? `${hours} hours for a broad goal; expected at least ${minHours}.`
                : null,
          },
        ]),
  ];
}

function listBuiltOn(graph: SkillGraphOutput, key: string): Set<string> {
  const byKey = new Map(graph.skills.map((skill) => [skill.key, skill]));
  const seen = new Set<string>();

  const walk = (from: string) =>
    (byKey.get(from)?.prerequisites ?? [])
      .filter((next) => !seen.has(next))
      .forEach((next) => {
        seen.add(next);
        walk(next);
      });

  walk(key);
  return seen;
}

/**
 * The learner's first lesson already teaches the first skill, so the graph starts with it as given,
 * after only what it builds on.
 */
function checkFirstSkill({
  expected,
  graph,
  input,
}: {
  expected?: SkillGraphExpected;
  graph: SkillGraphOutput;
  input: SkillGraphCase;
}): ExpectedCheck[] {
  const given = input.firstSkill;

  if (!given) {
    return [];
  }

  const index = graph.skills.findIndex((skill) => skill.key === given.key);
  const first = graph.skills[index];
  const builtOn = listBuiltOn(graph, given.key);

  const kept =
    first?.name === given.name &&
    first.phase === 1 &&
    graph.skills.slice(0, index).every((skill) => builtOn.has(skill.key) && skill.phase === 1);

  const needs = expected?.firstSkillBuildsOn;

  const listsBase =
    !needs ||
    graph.skills.some(
      (skill) =>
        first?.prerequisites.includes(skill.key) &&
        needs.every((terms) =>
          terms.some((term) => skill.name.toLowerCase().includes(term.toLowerCase())),
        ),
    );

  return [
    {
      criterion: "orderAndPrerequisites",
      problem: kept
        ? null
        : "The graph doesn't start with FIRST_SKILL as given, after only what it builds on.",
    },
    ...(needs
      ? [
          {
            criterion: "orderAndPrerequisites",
            problem: listsBase
              ? null
              : "FIRST_SKILL doesn't list the basics its later lessons use as a prerequisite.",
          },
        ]
      : []),
  ];
}

/** A skill's band is the depth of what it teaches, whoever studies it. */
function checkLevels({
  expected,
  graph,
}: {
  expected: SkillGraphExpected;
  graph: SkillGraphOutput;
}): ExpectedCheck[] {
  return (expected.levels ?? []).map(({ atMost, terms }) => {
    const above = graph.skills.filter(
      (skill) =>
        hasTerms({
          terms,
          text: `${skill.name} ${skill.description} ${skill.key} ${skill.course}`,
        }) && isAboveBand({ level: skill.level, max: atMost }),
    );

    return {
      criterion: "goalFit",
      problem:
        above.length > 0
          ? `Skills above the ${atMost} band: ${above.map((skill) => `"${skill.name}" (${skill.level})`).join(", ")}.`
          : null,
    };
  });
}

const SITUATION_CRITERIA: Record<SituationCheck["criterion"], string> = {
  order: "orderAndPrerequisites",
  shape: "noFiller",
  size: "granularity",
};

function checkLanguageBands({
  graph,
  input,
}: {
  graph: SkillGraphOutput;
  input: SkillGraphCase;
}): ExpectedCheck[] {
  if (input.goalKind !== "language") {
    return [];
  }

  const missing = findMissingLanguageBands(graph.skills);
  const linked = graph.skills.filter((skill) => skill.prerequisites.length > 0);

  const situations = checkSituations({
    opens: input.ownLevel === undefined || input.ownLevel === "none",
    situations: graph.skills.map((skill) => ({
      lessons: skill.estimatedLessons,
      level: skill.level,
      name: skill.name,
      text: skill.name,
    })),
  });

  return [
    ...situations.map(({ criterion, problem }) => ({
      criterion: SITUATION_CRITERIA[criterion],
      problem,
    })),
    {
      criterion: "orderAndPrerequisites",
      problem:
        linked.length > 0
          ? `Situations held back by a prerequisite: ${linked.map((skill) => `"${skill.name}"`).join(", ")}.`
          : null,
    },
    {
      criterion: "coverage",
      problem: missing.length > 0 ? `No situation in the ${missing.join(", ")} band.` : null,
    },
  ];
}

function checkExpected({
  expected,
  graph,
  input,
}: {
  expected?: SkillGraphExpected;
  graph: SkillGraphOutput;
  input: SkillGraphCase;
}) {
  const outline = input.examBlueprint;
  const section = expected?.writtenOptionSection;
  const later = expected?.laterSubject;

  const checks = [
    ...(expected
      ? [
          ...checkReuse({ expected, graph }),
          ...checkCourses({ expected, graph }),
          ...checkShape({ expected, graph }),
          ...checkLevels({ expected, graph }),
        ]
      : []),
    ...(expected?.taughtAreas ?? []).map((area) => ({
      criterion: "coverage",
      problem: graph.skills.some((skill) => skill.area === area) ? null : `No skills in ${area}.`,
    })),
    ...(later
      ? [
          {
            criterion: "orderAndPrerequisites",
            problem: graph.skills.some((skill) => skill.area === later && skill.phase === 1)
              ? `The exam starts ${later} in round 1 before its foundations.`
              : null,
          },
        ]
      : []),
    ...checkFirstSkill({ expected, graph, input }),
    ...checkLanguageBands({ graph, input }),
    ...(outline && section ? checkWrittenOptions({ graph, outline, section }) : []),
    ...(outline ? checkDomainShares({ graph, outline }) : []),
  ];

  return { failures: checks.filter(({ problem }) => problem !== null), total: checks.length };
}

/**
 * A bounded goal's first round answers what it asks in a simple case, never only its prerequisites.
 * A plan short on time keeps that skill whole, so the problem names its absence.
 */
function findLateOutcome(skills: readonly { outcome?: boolean; phase: number }[]): string | null {
  const first = Math.min(...skills.map((skill) => skill.phase));

  return skills.length === 0 || skills.some((skill) => skill.outcome && skill.phase === first)
    ? null
    : "No skill in the first round puts the parts together to answer the goal.";
}

function checkGraph({
  expected,
  input,
  output,
}: {
  expected?: SkillGraphExpected;
  input: SkillGraphCase;
  output: string;
}): CodeCheckResult {
  const graph = JSON.parse(output) as SkillGraphOutput;
  const bounded = buildsBoundedPath(input);
  const checks = bounded ? [...CHECKS, ...BOUNDED_CHECKS] : CHECKS;

  const problems = [
    ...findSkillGraphProblems({
      courseLevel: getGraphCourseLevel(input),
      exam: input.goalKind === "exam",
      skills: graph.skills,
    }),
    ...(graph.repaired ?? []),
  ];

  const uncovered = input.examBlueprint
    ? findUncoveredTopics({ outline: input.examBlueprint, skills: graph.skills }).map(
        ({ subject, topic }) => `No skill teaches "${topic}" of ${subject}.`,
      )
    : [];

  const late = bounded ? findLateOutcome(graph.skills) : null;

  const failing = new Set([
    ...problems.map((problem) => toCheck(problem.code)),
    ...(uncovered.length > 0 ? ["uncoveredTopic" as const] : []),
    ...(late ? ["lateOutcome" as const] : []),
  ]);

  const cases = checkExpected({ expected, graph, input });

  return {
    criteria: [
      ...new Set([
        ...[...failing].map((check) => CHECK_CRITERIA[check]),
        ...cases.failures.map((check) => check.criterion),
      ]),
    ],
    passed: checks.length + cases.total - failing.size - cases.failures.length,
    problems: [
      ...problems.map((problem) => problem.problem),
      ...uncovered,
      ...(late ? [late] : []),
      ...cases.failures.flatMap((check) => check.problem ?? []),
    ],
    total: checks.length + cases.total,
  };
}

export const checkSkillGraphOutput: TaskCodeChecks = ({ output, testCase }) =>
  checkGraph({
    expected: testCase.expected as SkillGraphExpected | undefined,
    input: testCase.userInput as SkillGraphCase,
    output,
  });
