import { describe, expect, it } from "vitest";
import { CACD_SHARED, cacdStructure } from "../../library/exams/_test-utils/cacd-structure";
import { blueprintStructure } from "../../library/exams/_test-utils/exam-structure";
import { type ExamStructure, examStructureSchema } from "../../library/exams/blueprint-contract";
import cgu from "../choices/_test-utils/cgu-2026-structure.json";
import { scoreMockPoints } from "../scoring/mock-points";
import { mockCandidate } from "./_test-utils/mock-candidate";
import { markPlannedItems } from "./mock-marking";
import { planOptionMock, toSubjectCandidates } from "./mock-option-plan";
import { getSubjectShares, listMockOptions } from "./mock-options";
import { type MockCandidate, planMock } from "./mock-plan";

const citation = { passage: "From the notice.", sourceId: "notice" };

type Section = NonNullable<ExamStructure["mock"]>["sections"][number];

function sitting(name: string, questions: number, day: number | null = null): Section {
  return { day, kind: "objective", minutes: questions, name, questions };
}

function multiPart(sections: Section[]): ExamStructure {
  return blueprintStructure({
    mock: {
      scoring: {
        description: "",
        finalShares: ["P1", "P2"].map((name) => ({ citation, parts: [name], share: 0.5 })),
        marking: ["P1", "P2"].map((part, index) => ({
          citation,
          format: "trueFalse",
          part,
          points: 1,
          questions: null,
          wrongPoints: index * 0.25,
        })),
        method: "raw",
        parts: [10, 20].map((questions, index) => ({
          citation,
          maxPoints: null,
          minimum: { unit: "points", value: 5 },
          name: `P${index + 1}`,
          qualifying: false,
          questions,
        })),
      },
      sections,
      timeLimitMinutes: 30,
      totalQuestions: 30,
    },
    subjects: [
      {
        citation,
        group: "P1",
        name: "Algebra",
        otherGroups: ["P2"],
        partNumbers: [{ citation, maxPoints: null, part: "P2", questions: 5 }],
        questions: 10,
        topics: [],
        weight: null,
      },
      { citation, group: "P2", name: "Biology", questions: 15, topics: [], weight: null },
    ],
  });
}

function bank(area: string, count: number): MockCandidate[] {
  return Array.from({ length: count }, (_, index) =>
    mockCandidate({
      area,
      difficulty: index,
      itemFormat: "trueFalse",
      itemId: `${area}#${index}`,
      skillId: area,
    }),
  );
}

function planAndMark(structure: ExamStructure, candidates: MockCandidate[], mockNumber = 0) {
  const plan = planMock({
    adaptive: structure.mock?.adaptive ?? false,
    candidates,
    fullLength: true,
    mockNumber,
    structure,
    subjectShares: getSubjectShares(structure),
  });

  const marking = markPlannedItems({ candidates, plan, structure })?.marking;

  if (!marking) {
    throw new Error("Expected objective marking");
  }

  return { marking, plan };
}

const algebra = bank("Algebra", 15);
const biology = bank("Biology", 15);

describe("a subject asked in two objective parts", () => {
  it("fills both parts' quotas and marks each item with its own part and penalty", () => {
    const { marking, plan } = planAndMark(multiPart([sitting("Objective", 30)]), [
      ...algebra,
      ...biology,
    ]);

    expect(plan.sections[0]?.itemIds).toHaveLength(30);

    expect(algebra.map(({ itemId }) => marking.items[itemId]?.part)).toStrictEqual([
      ...Array.from({ length: 10 }, () => "P1"),
      ...Array.from({ length: 5 }, () => "P2"),
    ]);

    expect(biology.map(({ itemId }) => marking.items[itemId]?.part)).toStrictEqual(
      Array.from({ length: 15 }, () => "P2"),
    );

    expect(marking.items["Algebra#10"]).toMatchObject({ points: 1, wrongPenalty: 0.25 });

    expect(marking.parts).toMatchObject([
      { maxPoints: 10, name: "P1" },
      { maxPoints: 20, name: "P2" },
    ]);
  });

  it("keeps the scored maximum when a subject also names a part with no objective count", () => {
    const structure = multiPart([sitting("Objective", 30)]);

    structure.subjects[0]?.otherGroups?.push("Uncounted");

    const { marking } = planAndMark(structure, [...algebra, ...biology]);

    expect(marking.maxPoints).toBe(30);
    expect(marking.parts.map(({ name }) => name)).toStrictEqual(["P1", "P2"]);
  });

  it("marks an uncounted named sitting when its only subject also sits another paper", () => {
    const base = multiPart([sitting("P1", 15, 1), { ...sitting("P2", 15, 2), questions: null }]);

    const structure: ExamStructure = {
      ...base,
      mock: base.mock && { ...base.mock, scoring: { ...base.mock.scoring, parts: [] } },
      subjects: [
        {
          citation,
          group: "P1",
          name: "Algebra",
          otherGroups: ["P2"],
          questions: null,
          topics: [],
          weight: null,
        },
      ],
    };

    const { marking, plan } = planAndMark(structure, algebra, 1);

    expect(plan.sections[0]?.itemIds).toHaveLength(15);

    expect(Object.values(marking.items)).toStrictEqual(
      Array.from({ length: 15 }, () => ({ part: "P2", points: 1, wrongPenalty: 0.25 })),
    );
  });

  it.each([false, true])(
    "uses only the sitting's quotas when on separate days is %s",
    (separate) => {
      const structure = multiPart([
        sitting("P1", 10, 1),
        sitting("P2 — Second sitting", 20, separate ? 2 : 1),
      ]);

      const candidates = [...algebra, ...biology];
      const first = planAndMark(structure, candidates);
      const second = separate ? planAndMark(structure, candidates, 1) : first;
      const p1 = first.plan.sections.find(({ name }) => name === "P1");
      const p2 = second.plan.sections.find(({ name }) => name === "P2 — Second sitting");

      expect(p1?.itemIds).toHaveLength(10);
      expect(p2?.itemIds).toHaveLength(20);
      expect(p2?.itemIds.filter((itemId) => itemId.startsWith("Algebra#"))).toHaveLength(5);
      expect(p2?.itemIds.every((itemId) => second.marking.items[itemId]?.part === "P2")).toBe(true);
    },
  );

  it("leaves a shared written part out of an objective-only mock", () => {
    const structure = multiPart([
      sitting("Objective", 30),
      { ...sitting("P3", 10), kind: "written" },
    ]);

    const subject = structure.subjects[0];

    subject?.otherGroups?.push("P3");
    subject?.partNumbers?.push({ citation, maxPoints: null, part: "P3", questions: 10 });

    const option = listMockOptions({ goalAreas: ["Algebra", "Biology"], structure }).find(
      ({ kind }) => kind === "full",
    );

    if (!option) {
      throw new Error("Expected a full mock option");
    }

    const candidates = [...algebra, ...biology];

    const plan = planOptionMock({
      candidates,
      option: { ...option, kind: "objective" },
      structure,
    });

    const marking = markPlannedItems({ candidates, plan, structure })?.marking;

    expect(plan.sections[0]?.itemIds).toHaveLength(30);
    expect(marking?.items["Algebra#14"]?.part).toBe("P2");
  });

  it("marks both adaptive routes in the second part", () => {
    const structure = multiPart([sitting("Module 1 P1", 10), sitting("Module 2 P2", 20)]);

    if (structure.mock) {
      structure.mock.adaptive = true;
    }

    const { marking, plan } = planAndMark(structure, [
      ...bank("Algebra", 20),
      ...bank("Biology", 30),
    ]);

    const routed = plan.sections[1]?.routing;

    expect(routed?.easier).toHaveLength(20);
    expect(routed?.harder).toHaveLength(20);

    expect(
      [...(routed?.easier ?? []), ...(routed?.harder ?? [])].every(
        (itemId) => marking.items[itemId]?.part === "P2",
      ),
    ).toBe(true);
  });

  it("gives full marks and a met minimum only to the first part when all its answers are correct", () => {
    const structure = multiPart([sitting("Objective", 30)]);
    const { marking } = planAndMark(structure, [...algebra, ...biology]);

    const correct = new Set(algebra.slice(0, 10).map(({ itemId }) => itemId));

    const points = scoreMockPoints({
      answers: Object.entries(marking.items).map(([itemId, itemMarking]) => ({
        credit: correct.has(itemId) ? 1 : 0,
        marking: itemMarking,
        outcome: correct.has(itemId) ? "right" : "blank",
      })),
      marking,
      scope: "full",
    });

    const weighted = (structure.mock?.scoring.finalShares ?? []).reduce((total, term) => {
      const part = points.parts.find(({ name }) => term.parts.includes(name));
      return total + (part?.max ? (part.earned / part.max) * term.share : 0);
    }, 0);

    expect(points.parts).toMatchObject([
      { earned: 10, max: 10, met: true, name: "P1" },
      { earned: 0, max: 20, met: false, name: "P2" },
    ]);

    expect(weighted).toBe(0.5);
  });

  it.each([false, true])(
    "keeps both CACD objective sittings, with the first phase as group: %s",
    (objectiveGroup) => {
      const blueprint = cacdStructure({ secondQuestions: 8 });

      const structure: ExamStructure = {
        ...blueprint,
        subjects: blueprint.subjects.map((subject) =>
          objectiveGroup && subject.otherGroups
            ? { ...subject, group: "Primeira Fase", otherGroups: ["Segunda Fase"] }
            : subject,
        ),
      };

      const candidates = [...CACD_SHARED, "História Mundial"].flatMap((area) => bank(area, 30));
      const { marking, plan } = planAndMark(structure, candidates);

      expect(plan.sections.map(({ name, questions }) => ({ name, questions }))).toStrictEqual([
        { name: "Prova objetiva da Primeira Fase — primeiro período", questions: 120 },
        { name: "Prova objetiva da Primeira Fase — segundo período", questions: 120 },
      ]);

      expect(Object.values(marking.items).map(({ part }) => part)).toHaveLength(240);

      expect(new Set(Object.values(marking.items).map(({ part }) => part))).toStrictEqual(
        new Set(["Primeira Fase"]),
      );
    },
  );

  it("keeps the CGU sitting's three scored parts at 40, 40 and 90 items", () => {
    const structure = examStructureSchema.parse(cgu);

    structure.subjects = structure.subjects.filter(
      ({ group, name }) => !group?.includes("(P3)") || name === "Auditoria",
    );

    const candidates = toSubjectCandidates({
      candidates: structure.subjects.flatMap(({ name }) => bank(name, 90)),
      structure,
    });

    const { marking } = planAndMark(structure, candidates);

    const byPart = Map.groupBy(Object.values(marking.items), ({ part }) => part);

    expect([...byPart.values()].map((items) => items.length)).toStrictEqual([40, 40, 90]);

    expect([...byPart.values()].map((items) => items[0]?.points)).toStrictEqual([1, 1, 2]);
  });
});

describe("a part with both an objective and a written sitting", () => {
  it("keeps a subject's objective quota in it", () => {
    const structure = multiPart([
      sitting("P1", 10),
      sitting("P2", 20),
      { ...sitting("P2", 5), kind: "written" },
    ]);

    expect(getSubjectShares(structure)).toContainEqual({
      group: "P2",
      name: "Algebra",
      partOf: null,
      questions: 5,
    });
  });

  it("counts its objective points toward the exam's maximum", () => {
    const structure = multiPart([
      sitting("P1", 10),
      sitting("P2", 20),
      { ...sitting("P2", 5), kind: "written" },
    ]);

    const { marking } = planAndMark(structure, [...algebra, ...biology]);

    expect(marking.parts).toMatchObject([
      { maxPoints: 10, name: "P1", objective: true },
      { maxPoints: 20, name: "P2", objective: true },
    ]);
  });
});
