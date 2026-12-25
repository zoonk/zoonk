import { type SkillStateCounts, countSkillStates } from "../learner/mastery-state";
import {
  type PreparationSkill,
  type UnseenAnswer,
  getPreparationComponents,
  getPreparationValue,
} from "./preparation-math";

export type AreaPreparation = {
  areaId: string;
  needsPractice: boolean;
  preparation: number;
  skills: SkillStateCounts;
  title: string;
};

const NEEDS_PRACTICE_QUALITY = 0.7;

type AreaMeasure = { area: AreaPreparation; quality: number | null };

function measureArea({
  answers,
  area,
  now,
  skills,
}: {
  answers: readonly UnseenAnswer[];
  area: { areaId: string; title: string };
  now: Date;
  skills: readonly PreparationSkill[];
}): AreaMeasure {
  const areaSkills = skills.filter((skill) => skill.areaId === area.areaId);
  const skillIds = new Set(areaSkills.map((skill) => skill.skillId));
  const areaAnswers = answers.filter((answer) => skillIds.has(answer.skillId));

  const components = getPreparationComponents({
    answers: areaAnswers,
    asOf: now,
    mocks: [],
    skills: areaSkills,
  });

  const preparation = getPreparationValue(components, { needsTest: false });
  const coverage = components.coverage.value;
  const quality = coverage > 0 ? preparation / coverage : null;
  const counts = countSkillStates(areaSkills);

  return {
    area: {
      ...area,
      needsPractice: counts.fading > 0 || (quality !== null && quality < NEEDS_PRACTICE_QUALITY),
      preparation,
      skills: counts,
    },
    quality,
  };
}

/** An area not reached yet is never the weakest: being early in the plan isn't a weakness. */
export function getAreaPreparations({
  answers,
  areas,
  now,
  skills,
}: {
  answers: readonly UnseenAnswer[];
  areas: readonly { areaId: string; title: string }[];
  now: Date;
  skills: readonly PreparationSkill[];
}): { areas: AreaPreparation[]; weakestAreaId: string | null } {
  const measured = areas.map((area) => measureArea({ answers, area, now, skills }));

  const weakest = measured
    .filter(({ quality }) => quality !== null)
    .toSorted(
      (a, b) => (a.quality ?? 0) - (b.quality ?? 0) || a.area.preparation - b.area.preparation,
    )[0];

  return { areas: measured.map(({ area }) => area), weakestAreaId: weakest?.area.areaId ?? null };
}
