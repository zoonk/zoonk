import { computingLanguagesActivities } from "./activity-contents/computing-languages";
import { budget, purchases, receipt } from "./activity-contents/fill-table";
import { geometryProbabilityActivities } from "./activity-contents/geometry-probability";
import { musicAnySubjectActivities } from "./activity-contents/music-any-subject";
import { numbersAlgebraActivities } from "./activity-contents/numbers-algebra";
import { play } from "./activity-contents/play";
import { indicators, light, response, rods } from "./activity-contents/scene";
import { scienceMoneyActivities } from "./activity-contents/science-money";
import { societyReasoningActivities } from "./activity-contents/society-reasoning";

export const tableFixtures = { budget, purchases, receipt };
export const sceneFixtures = { indicators, light, response, rods };

/** In catalog order, so a preview lists the templates the way the catalog groups them. */
export const activityFixtureAreas: readonly {
  fixtures: Readonly<Record<string, Record<string, unknown> & { template: string }>>;
  title: string;
}[] = [
  { fixtures: numbersAlgebraActivities, title: "Numbers and algebra" },
  { fixtures: geometryProbabilityActivities, title: "Geometry and probability" },
  {
    fixtures: { ...scienceMoneyActivities, fillTable: purchases, scene: light },
    title: "Science and money",
  },
  { fixtures: computingLanguagesActivities, title: "Computing and languages" },
  { fixtures: societyReasoningActivities, title: "Society and reasoning" },
  { fixtures: { ...musicAnySubjectActivities, play }, title: "Music and any subject" },
];

/** Plain JSON: parse it with core's `activityContentSchema` for typed fields. */
export const activityContentFixtures = {
  ...numbersAlgebraActivities,
  ...geometryProbabilityActivities,
  ...scienceMoneyActivities,
  fillTable: purchases,
  scene: light,
  ...computingLanguagesActivities,
  ...societyReasoningActivities,
  ...musicAnySubjectActivities,
  play,
};

export { engineModeFixtures } from "./activity-contents/engine-modes";
export { playedAnswers } from "./activity-contents/play";
export { programInputFixtures } from "./activity-contents/program-input";
export { sandboxCodeRunnerFixtures } from "./activity-contents/sandbox-code-runners";
export { regionPractice } from "./activity-contents/society-reasoning";
export {
  writtenPracticeFixtures,
  writtenPracticeLanguages,
} from "./activity-contents/written-practices";
