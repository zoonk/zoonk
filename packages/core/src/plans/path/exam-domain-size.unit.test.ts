import { describe, expect, it } from "vitest";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { readExamDomains, sizeExamDomains } from "./exam-domain-size";
import { type PlanGraph } from "./plan-state";

const SECTION = "Reading and Writing";
const citation = { passage: "Official domain table", sourceId: "spec" };

const DOMAINS = [
  { name: "Information and Ideas", share: 0.26 },
  { name: "Craft and Structure", share: 0.28 },
  { name: "Expression of Ideas", share: 0.2 },
  { name: "Standard English Conventions", share: 0.26 },
];

const topicOf = (domain: string) => `${domain} topic`;

function structureOf(subjects: ExamStructure["subjects"]): ExamStructure {
  return { formats: [], mock: null, rules: [], subjects };
}

/** The section is one subject and its domains are its headings. */
const asHeadings = structureOf([
  {
    citation,
    name: SECTION,
    questions: 54,
    topicGroups: DOMAINS.map(({ name, share }) => ({
      basis: "questions",
      citation,
      name,
      share,
      topics: [topicOf(name)],
    })),
    topics: DOMAINS.map(({ name }) => topicOf(name)),
    weight: null,
  },
]);

/** The section is a scored part and its domains are the subjects it seats. */
const asSubjects = structureOf(
  DOMAINS.map(({ name, share }) => ({
    citation,
    group: SECTION,
    name,
    partShares: [{ basis: "questions", citation, part: SECTION, share }],
    questions: null,
    topics: [topicOf(name)],
    weight: null,
  })),
);

function graphIn(areaOf: (domain: string) => string): PlanGraph {
  return {
    phases: [{ milestone: null, name: SECTION }],
    skills: DOMAINS.map(({ name }, index) => ({
      area: areaOf(name),
      lessons: 5,
      name,
      phase: 0,
      skillId: `skill-${index}`,
      topics: [topicOf(name)],
      weight: null,
    })),
  };
}

function sizeLessons({
  areasBySubject,
  graph,
  structure,
}: {
  areasBySubject: Map<string, string[]>;
  graph: PlanGraph;
  structure: ExamStructure;
}) {
  const sized = sizeExamDomains({
    domains: readExamDomains(structure, areasBySubject).examDomains,
    graph,
    lessons: [],
    settled: new Set(),
  });

  return Object.fromEntries(sized.skills.map((skill) => [skill.name, skill.lessons]));
}

describe(sizeExamDomains, () => {
  const official = {
    "Craft and Structure": 6,
    "Expression of Ideas": 4,
    "Information and Ideas": 5,
    "Standard English Conventions": 5,
  };

  it("sizes a section's domains by their official shares when they are its subject's headings", () => {
    expect(
      sizeLessons({
        areasBySubject: new Map([[SECTION, [SECTION]]]),
        graph: graphIn(() => SECTION),
        structure: asHeadings,
      }),
    ).toStrictEqual(official);
  });

  it("sizes a section's domains by their official shares when they are the subjects it seats", () => {
    expect(
      sizeLessons({
        areasBySubject: new Map(DOMAINS.map(({ name }) => [name, [name]])),
        graph: graphIn((domain) => domain),
        structure: asSubjects,
      }),
    ).toStrictEqual(official);
  });

  it("keeps each subject's heading shares inside its share of the part, names and topics repeated", () => {
    const papers = [
      { name: "Physics", share: 0.8 },
      { name: "Chemistry", share: 0.2 },
    ].map(({ name, share }) => ({
      citation,
      group: "Paper",
      name,
      partShares: [{ basis: "questions" as const, citation, part: "Paper", share }],
      questions: null,
      topicGroups: [
        {
          basis: "questions" as const,
          citation,
          name: "Theory",
          share: 0.8,
          topics: [`${name} theory`, "Thermodynamics"],
        },
        {
          basis: "questions" as const,
          citation,
          name: "Practice",
          share: 0.2,
          topics: [`${name} practice`],
        },
      ],
      topics: [],
      weight: null,
    }));

    expect(
      sizeLessons({
        areasBySubject: new Map(papers.map(({ name }) => [name, [name]])),
        graph: {
          phases: [{ milestone: null, name: "Paper" }],
          skills: papers.flatMap(({ name }) =>
            ["theory", "lab", "practice"].map((kind) => ({
              area: name,
              lessons: 10,
              name: `${name} ${kind}`,
              phase: 0,
              skillId: `${name}-${kind}`,
              topics: kind === "practice" ? [`${name} practice`] : ["Thermodynamics"],
              weight: null,
            })),
          ),
        },
        structure: structureOf(papers),
      }),
    ).toStrictEqual({
      "Chemistry lab": 5,
      "Chemistry practice": 2,
      "Chemistry theory": 5,
      "Physics lab": 19,
      "Physics practice": 10,
      "Physics theory": 19,
    });
  });
});
