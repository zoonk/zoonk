import { type GoalKind, type MasteryState } from "@zoonk/db";

const HIGH_EXAM_WEIGHT = 4;

type SkillBar = "learning" | "solid";

const AT_LEAST_SOLID = new Set<MasteryState>(["mastered", "solid"]);

type GoalSkill = {
  areaId: string | null;
  areaTitle: string | null;
  name: string;
  skillId: string;
  state: MasteryState;
};

type StillNeededArea = {
  areaId: string;
  left: { name: string; skillId: string }[];
  title: string;
  total: number;
};

export type StillNeeded = {
  areas: StillNeededArea[];
  left: number;
  rule: "examWeighted" | "solid";
};

const OTHER_AREA_ID = "other";

function getSkillBar({
  goalKind,
  weight,
}: {
  goalKind: GoalKind;
  weight: number | null;
}): SkillBar {
  if (goalKind !== "exam") {
    return "solid";
  }

  return weight !== null && weight >= HIGH_EXAM_WEIGHT ? "solid" : "learning";
}

function isBelowBar({ bar, state }: { bar: SkillBar; state: MasteryState }): boolean {
  return bar === "solid" ? !AT_LEAST_SOLID.has(state) : state === "new";
}

function skillsBelowGoalBar({
  goalKind,
  skills,
  weights,
}: {
  goalKind: GoalKind;
  skills: readonly GoalSkill[];
  weights: ReadonlyMap<string, number | null>;
}) {
  return skills.filter((skill) =>
    isBelowBar({
      bar: getSkillBar({ goalKind, weight: weights.get(skill.skillId) ?? null }),
      state: skill.state,
    }),
  );
}

export function buildPathStillNeeded({
  goalKind,
  skills,
  weights,
}: {
  goalKind: GoalKind;
  skills: readonly GoalSkill[];
  weights: ReadonlyMap<string, number | null>;
}): StillNeeded {
  const left = skillsBelowGoalBar({ goalKind, skills, weights });
  const leftIds = new Set(left.map((skill) => skill.skillId));
  const grouped = Map.groupBy(skills, (skill) => skill.areaId ?? OTHER_AREA_ID);

  return {
    areas: [...grouped].map(([areaId, inArea]) => ({
      areaId,
      left: inArea
        .filter((skill) => leftIds.has(skill.skillId))
        .map(({ name, skillId }) => ({ name, skillId })),
      title: inArea[0]?.areaTitle ?? "",
      total: inArea.length,
    })),
    left: left.length,
    rule: goalKind === "exam" ? "examWeighted" : "solid",
  };
}
