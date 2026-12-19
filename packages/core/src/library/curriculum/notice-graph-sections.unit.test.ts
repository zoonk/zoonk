import { type ExamOutline } from "@zoonk/ai/tasks/curriculum/exam-outline";
import { describe, expect, it } from "vitest";
import {
  addNoticeSections,
  listMissingNoticeSubjects,
  placeNoticeSkills,
  requireNoticeSection,
} from "./notice-graph-sections";
import { type GoalSkillGraph } from "./save-goal-skills";

const OUTLINE: ExamOutline = {
  name: "Board exam",
  notes: [],
  subjects: [
    { group: null, name: "Biology", questions: null, topics: ["Cells", "Genes"], weight: null },
    { group: null, name: "Statistics", questions: null, topics: ["Sampling"], weight: null },
  ],
  topicFrequency: [],
};

const OPENING = {
  area: "Biology",
  course: "bio",
  description: "Identify the parts of a cell.",
  estimatedLessons: 3,
  examWeight: null,
  key: "cell",
  level: "beginner" as const,
  name: "Identify cell structures",
  phase: 1,
  prerequisites: [],
  topics: ["Cells"],
};

const GRAPH: GoalSkillGraph = {
  courses: [{ countrySpecific: false, key: "bio", levels: ["beginner"], title: "Biology" }],
  estimatedHours: 1,
  phases: [{ estimatedHours: 1, milestone: "Explain cell structures", title: "Foundations" }],
  skills: [OPENING],
};

function missingSkill({ area, topic }: { area: string; topic: string }) {
  return {
    area,
    description: topic,
    estimatedLessons: 7,
    examWeight: null,
    name: topic,
    prerequisites: [],
    reference: "Notice",
    syllabusLine: topic,
    topics: [topic],
  };
}

describe(listMissingNoticeSubjects, () => {
  it("asks for a scored subject the notice gives no syllabus, but not for a name alone", () => {
    const outline: ExamOutline = {
      ...OUTLINE,
      subjects: [
        ...OUTLINE.subjects,
        { group: null, name: "English", questions: 30, topics: [], weight: null },
        { group: null, name: "Latin", questions: null, topics: [], weight: 0.1 },
        { group: null, name: "History of dance", questions: null, topics: [], weight: null },
      ],
    };

    expect(listMissingNoticeSubjects({ graph: GRAPH, outline })).toStrictEqual(["S2", "S3", "S4"]);
  });

  it("asks for an option the notice only names, since a learner who picks it sits it", () => {
    const named = { group: null, questions: null, topics: [], weight: null };

    const outline: ExamOutline = {
      ...OUTLINE,
      subjects: [
        ...OUTLINE.subjects.slice(0, 1),
        { ...named, choiceGroup: "Modules", name: "Law" },
        { ...named, name: "Moot court", onlyFor: ["Law"] },
        { ...named, name: "History of dance" },
      ],
    };

    expect(listMissingNoticeSubjects({ graph: GRAPH, outline })).toStrictEqual(["S2", "S3"]);
  });
});

describe(placeNoticeSkills, () => {
  it.each([false, true])("defers coverage while a subject is absent (other gaps: %s)", (other) => {
    const result = placeNoticeSkills({
      coverage: {
        examWeights: [{ examWeight: 4, key: OPENING.key }],
        missing: [
          missingSkill({ area: "Statistics", topic: "Sampling" }),
          ...(other ? [missingSkill({ area: "Biology", topic: "Genes" })] : []),
        ],
        placements: [{ area: "Biology", key: OPENING.key, topics: ["Cells"] }],
      },
      graph: { ...GRAPH, skills: [{ ...OPENING, area: "", topics: [] }] },
      outline: OUTLINE,
    });

    expect(result).toMatchObject({
      changed: true,
      graph: { skills: [{ area: "Biology", examWeight: 4, topics: ["Cells"] }] },
      missingSubjects: ["S2"],
      needsCoverage: other,
    });
  });

  it("applies coverage immediately when the graph teaches every subject", () => {
    const result = placeNoticeSkills({
      coverage: {
        examWeights: [],
        missing: [missingSkill({ area: "Biology", topic: "Genes" })],
        placements: [],
      },
      graph: {
        ...GRAPH,
        skills: [OPENING, { ...OPENING, area: "Statistics", key: "sample", topics: ["Sampling"] }],
      },
      outline: OUTLINE,
    });

    expect(result).toMatchObject({
      changed: true,
      graph: { skills: [{ key: "cell" }, { name: "Genes", topics: ["Genes"] }, { key: "sample" }] },
      missingSubjects: [],
      needsCoverage: false,
    });
  });
});

const FRAME: Parameters<typeof addNoticeSections>[0]["frame"] = {
  courses: [
    ...GRAPH.courses,
    { countrySpecific: false, key: "stats", levels: ["beginner"], title: "Statistics" },
    { countrySpecific: false, key: "physics", levels: ["beginner"], title: "Physics" },
  ],
  phases: [{ milestone: "Compare sampling methods", title: "Sampling" }],
  sections: [
    {
      area: "Statistics",
      course: "stats",
      estimatedLessons: 8,
      phases: [1],
      skills: 1,
      subject: "S2",
    },
  ],
};

const WRITTEN = {
  output: {
    skills: [
      {
        ...OPENING,
        area: "Statistics",
        course: "stats",
        description: "Compare ways to draw a sample.",
        estimatedLessons: 8,
        key: "sample",
        name: "Compare sampling methods",
        outcome: false,
        topics: ["S2.1"],
      },
    ],
  },
  provenance: {
    generatedAt: "2026-11-29T00:00:00.000Z",
    latencyMs: 10,
    model: "test/section-writer",
    promptVersion: "test",
    provider: "test",
    requestedModel: "test/section-writer",
    runId: "section-run",
    usage: {},
  },
};

describe(addNoticeSections, () => {
  it.each([
    { expected: false, pending: false, topics: ["Cells", "Genes"] },
    { expected: true, pending: false, topics: ["Cells"] },
  ])(
    "reports remaining coverage as $expected with pending $pending and topics $topics",
    ({ expected, pending, topics }) => {
      const opening = { ...OPENING, topics };

      const result = addNoticeSections({
        frame: FRAME,
        graph: { ...GRAPH, skills: [opening] },
        needsCoverage: pending,
        outline: OUTLINE,
        written: [WRITTEN],
      });

      expect(result.graph.skills).toMatchObject([
        opening,
        { area: "Statistics", estimatedLessons: 8, key: "notice-s2-sample", topics: ["Sampling"] },
      ]);

      expect(result.graph.phases).toStrictEqual(GRAPH.phases);
      expect(result.graph.courses.map(({ key }) => key)).toStrictEqual(["bio", "stats"]);
      expect(result.provenanceByKey).toStrictEqual({ "notice-s2-sample": WRITTEN.provenance });
      expect(result.needsCoverage).toBe(expected);
    },
  );

  it("rejects a section draft that leaves a requested subject untaught", () => {
    expect(() =>
      addNoticeSections({
        frame: FRAME,
        graph: GRAPH,
        needsCoverage: false,
        outline: OUTLINE,
        written: [],
      }),
    ).toThrow("The graph writer must teach every requested notice section.");
  });
});

describe(requireNoticeSection, () => {
  it("rejects a section response with no skills before assembling the graph", () => {
    expect(() => requireNoticeSection({ ...WRITTEN, output: { skills: [] } })).toThrow(
      "No skills were written for the notice sections.",
    );
  });
});
