import { type CourseLevel } from "@zoonk/db";
import {
  array,
  assert,
  boolean,
  constantFrom,
  integer,
  property,
  record,
  subarray,
} from "fast-check";
import { describe, expect, it } from "vitest";
import { findNextQuestion } from "./_utils/next-placement-skill";
import { type PlacementEvidence } from "./placement-beliefs";
import { type PlacementSkill } from "./placement-graph";
import { listKnownSkillIds, readSkillStatuses } from "./placement-known";
import {
  type OwnLevel,
  chooseNextPlacementSkill,
  getAreaStarts,
  isPlacementSettled,
} from "./placement-steps";

const CHAIN: PlacementSkill[] = [
  { id: "funcoes", order: 0, prerequisiteIds: [], round: 0, sectionTitle: "Math" },
  { id: "graficos", order: 1, prerequisiteIds: ["funcoes"], round: 0, sectionTitle: "Math" },
  { id: "modelos", order: 2, prerequisiteIds: ["graficos"], round: 0, sectionTitle: "Math" },
];

const CLAIMED: PlacementSkill[] = [
  {
    band: "beginner",
    foundation: true,
    id: "adm-atos",
    order: 0,
    prerequisiteIds: [],
    round: 0,
    sectionTitle: "Administrative law",
  },
  {
    band: "intermediate",
    id: "adm-licitacoes",
    order: 1,
    prerequisiteIds: ["adm-atos"],
    round: 1,
    sectionTitle: "Administrative law",
  },
  {
    band: "beginner",
    id: "pt-ortografia",
    order: 2,
    prerequisiteIds: [],
    round: 0,
    sectionTitle: "Portuguese",
  },
  {
    band: "intermediate",
    id: "pt-sintaxe",
    order: 3,
    prerequisiteIds: [],
    round: 1,
    sectionTitle: "Portuguese",
  },
];

const CONTRADICTED: PlacementSkill[] = [
  {
    band: "intermediate",
    id: "principles",
    order: 0,
    prerequisiteIds: [],
    round: 0,
    sectionTitle: "Law",
  },
  {
    band: null,
    id: "stateLaw",
    order: 1,
    prerequisiteIds: ["principles"],
    round: 0,
    sectionTitle: "Law",
  },
  {
    band: "beginner",
    id: "oversight",
    order: 2,
    prerequisiteIds: [],
    round: 0,
    sectionTitle: "Law",
  },
  {
    band: null,
    id: "audits",
    order: 3,
    prerequisiteIds: ["oversight"],
    round: 0,
    sectionTitle: "Law",
  },
];

function answer(
  skillId: string,
  outcome: PlacementEvidence["outcome"],
  format: PlacementEvidence["format"] = "multipleChoice",
): PlacementEvidence {
  return {
    ...(format === "multipleChoice" && { content: { options: ["a", "b", "c", "d"], select: 1 } }),
    format,
    outcome,
    skillId,
  };
}

function confirmation(skillId: string): PlacementEvidence[] {
  return [
    { ...answer(skillId, "correct"), itemId: "quick" },
    ...[1, 2, 3].map((index) => ({
      ...answer(skillId, "correct", "order"),
      content: { steps: ["a", "b", "c", "d"] },
      itemId: `order-${index}`,
    })),
  ];
}

function statusesOf({
  evidence,
  ...claims
}: {
  evidence: PlacementEvidence[];
  knownAreas?: string[];
  ownLevel?: "intermediate";
}) {
  return readSkillStatuses({
    ...claims,
    answers: evidence,
    evidence,
    skills: [...CHAIN, ...CLAIMED],
  });
}

describe(readSkillStatuses, () => {
  it("keeps a slipped skill in the plan while the next skill can still earn a skip", () => {
    const skills = ["first", "next"].map((id, order) => ({
      id,
      order,
      prerequisiteIds: [],
      round: 0,
      sectionTitle: "Law",
    }));

    const evidence = [
      { ...answer("first", "correct"), itemId: "one" },
      { ...answer("first", "wrong"), itemId: "two" },
    ];

    const statuses = readSkillStatuses({ answers: evidence, evidence, skills });
    const skillIds = skills.map((skill) => skill.id);

    expect(
      chooseNextPlacementSkill({ askableSkillIds: new Set(skillIds), evidence, skills, statuses }),
    ).toBe("next");

    const later = [
      ...evidence,
      ...confirmation("next"),
      { ...answer("first", "correct"), itemId: "three" },
    ];

    const settled = readSkillStatuses({ answers: later, evidence: later, skills });

    expect(getAreaStarts({ skills, statuses: settled })).toStrictEqual([
      { area: "Law", confident: true, startSkillId: "first" },
    ]);

    expect(listKnownSkillIds({ answers: later, evidence: later, skillIds })).toStrictEqual([
      "next",
    ]);

    expect(
      findNextQuestion({
        choice: { evidence: later, skills, statuses: settled },
        items: [
          {
            content: { steps: ["a", "b", "c", "d"] },
            format: "order",
            id: "tap",
            seen: false,
            skillId: "first",
          },
        ],
        preparingSkillIds: new Set(),
        quickFormat: "multipleChoice",
        waitsForExam: false,
      }).item,
    ).toBeNull();
  });

  it("takes as known only what a skill's own answers confirm; what a right answer builds on is to confirm", () => {
    const statuses = statusesOf({ evidence: confirmation("graficos") });

    expect(["funcoes", "graficos", "modelos"].map((id) => statuses.get(id))).toStrictEqual([
      "inferred",
      "known",
      "unsure",
    ]);
  });

  it("takes nothing the learner only said as known: a subject they know well, the bands below their level", () => {
    const subject = statusesOf({ evidence: [], knownAreas: ["Administrative law"] });
    const level = statusesOf({ evidence: [], ownLevel: "intermediate" });

    expect(subject.get("adm-atos")).toBe("claimed");
    expect(subject.get("adm-licitacoes")).toBe("unsure");

    expect([level.get("adm-atos"), level.get("pt-ortografia")]).toStrictEqual([
      "claimed",
      "claimed",
    ]);

    expect([...subject.values(), ...level.values()]).not.toContain("known");
  });

  it("takes a claimed skill as known once its own answers confirm it, and as a gap after a miss", () => {
    const confirmed = statusesOf({
      evidence: confirmation("adm-atos"),
      knownAreas: ["Administrative law"],
    });

    const missed = statusesOf({
      evidence: [answer("adm-atos", "dontKnow")],
      knownAreas: ["Administrative law"],
    });

    expect(confirmed.get("adm-atos")).toBe("known");
    expect(missed.get("adm-atos")).toBe("unknown");
  });

  it("keeps what a skill's own answers decided when its subject's other answers contradict its Library level", () => {
    const evidence = [
      answer("oversight", "wrong"),
      ...confirmation("principles"),
      answer("oversight", "wrong"),
    ];

    const statuses = readSkillStatuses({ answers: evidence, evidence, skills: CONTRADICTED });

    expect([statuses.get("principles"), statuses.get("oversight")]).toStrictEqual([
      "known",
      "unknown",
    ]);
  });
});

type Learner = {
  knownAreas: string[];
  knows: ReadonlySet<string>;
  ownLevel: OwnLevel | null;
  skills: PlacementSkill[];
};

function walk(
  learner: Learner,
  evidence: readonly PlacementEvidence[] = [],
): readonly PlacementEvidence[] {
  const { knownAreas, knows, ownLevel, skills } = learner;

  const statuses = readSkillStatuses({ answers: evidence, evidence, knownAreas, ownLevel, skills });

  const next = isPlacementSettled({ skills, statuses })
    ? null
    : chooseNextPlacementSkill({
        askableSkillIds: new Set(skills.map((skill) => skill.id)),
        evidence,
        ownLevel,
        skills,
        statuses,
      });

  if (!next || evidence.length >= 100) {
    return evidence;
  }

  const count = evidence.filter((entry) => entry.skillId === next).length;
  const item = confirmation(next)[count] ?? answer(next, "wrong");

  return walk(learner, [
    ...evidence,
    { ...item, itemId: `item-${evidence.length}`, outcome: knows.has(next) ? "correct" : "wrong" },
  ]);
}

const AREAS = ["Law", "Math"];

const learners = record({
  knownAreas: subarray(AREAS),
  ownLevel: constantFrom<OwnLevel | null>(null, "none", "basic", "intermediate", "advanced"),
  phaseSplit: integer({ max: 8, min: 1 }),
  skills: array(
    record({
      area: constantFrom(...AREAS),
      band: constantFrom<CourseLevel | null>(
        null,
        "overview",
        "beginner",
        "intermediate",
        "advanced",
      ),
      foundation: boolean(),
      knows: boolean(),
      prerequisites: array(boolean(), { maxLength: 7, minLength: 7 }),
    }),
    { maxLength: 8, minLength: 2 },
  ),
}).map(({ phaseSplit, skills, ...learner }): Learner => ({
  ...learner,
  knows: new Set(skills.flatMap((skill, index) => (skill.knows ? [`s${index}`] : []))),
  skills: skills.map((skill, index) => ({
    band: skill.band,
    foundation: skill.foundation,
    id: `s${index}`,
    order: index,
    prerequisiteIds: skill.prerequisites
      .slice(0, index)
      .flatMap((isPrerequisite, earlier) => (isPrerequisite ? [`s${earlier}`] : [])),
    round: index < phaseSplit ? 0 : 1,
    sectionTitle: skill.area,
  })),
}));

describe("placement with a learner who answers consistently", () => {
  it("settles, asking no skill more often than its own answers need", async () => {
    const knowsHarderNotEasier: Learner = {
      knownAreas: [],
      knows: new Set(["principles", "stateLaw"]),
      ownLevel: null,
      skills: CONTRADICTED,
    };

    await assert(
      property(learners, (learner) => {
        const evidence = walk(learner);
        const asked = Map.groupBy(evidence, (placementAnswer) => placementAnswer.skillId);

        const statuses = readSkillStatuses({
          answers: evidence,
          evidence,
          knownAreas: learner.knownAreas,
          ownLevel: learner.ownLevel,
          skills: learner.skills,
        });

        expect(isPlacementSettled({ skills: learner.skills, statuses })).toBe(true);

        expect(
          Math.max(...[...asked.values()].map((answers) => answers.length)),
        ).toBeLessThanOrEqual(4);
      }),
      { examples: [[knowsHarderNotEasier]] },
    );
  });
});

function known(evidence: PlacementEvidence[]) {
  return listKnownSkillIds({ answers: evidence, evidence, skillIds: ["funcoes"] });
}

describe(listKnownSkillIds, () => {
  it("requires one quick answer and three low-guess answers", () => {
    const right = answer("funcoes", "correct");

    expect(known([right])).toStrictEqual([]);
    expect(known([right, right])).toStrictEqual([]);
    expect(known(confirmation("funcoes"))).toStrictEqual(["funcoes"]);

    expect(
      statusesOf({
        evidence: [answer("adm-atos", "correct")],
        knownAreas: ["Administrative law"],
      }).get("adm-atos"),
    ).toBe("claimed");
  });

  it("never confirms from true-or-false answers", () => {
    const right = answer("funcoes", "correct", "trueFalse");

    expect(known([right, right])).toStrictEqual([]);
    expect(known([right, right, right])).toStrictEqual([]);
    expect(known([right, right, right, answer("funcoes", "wrong", "trueFalse")])).toStrictEqual([]);
  });
});

describe("what placement asks first", () => {
  it("asks a subject's skills taken on the learner's word first, the earliest first", () => {
    const next = chooseNextPlacementSkill({
      askableSkillIds: new Set(CLAIMED.map((skill) => skill.id)),
      evidence: [],
      ownLevel: "intermediate",
      skills: CLAIMED,
      statuses: statusesOf({ evidence: [], ownLevel: "intermediate" }),
    });

    expect(next).toBe("adm-atos");
  });
});
