import { sumLanguageModelUsage } from "@zoonk/ai/provenance/combine-task-provenance";
import {
  type PlacementItemsParams,
  type PlacementSkillItems,
  generatePlacementItems,
} from "@zoonk/ai/tasks/items/placement-items";
import { writeDrawings } from "../generate-items/with-drawings";

/** Placement questions decide whether a learner skips lessons, so a drawing is written at high. */
const DRAWING_REASONING = "high";

type DrawingCall = Pick<
  PlacementItemsParams,
  | "country"
  | "data"
  | "examFormat"
  | "language"
  | "model"
  | "practitioner"
  | "quickFormat"
  | "serviceTier"
  | "targetLanguage"
  | "useFallback"
>;

/** One skill's quick questions with the ones its requests drew, as the workflow writes them. */
async function drawSkill({
  call,
  skill,
  written,
}: {
  call: DrawingCall;
  skill: PlacementItemsParams["skills"][number];
  written: PlacementSkillItems;
}) {
  const drawn = await writeDrawings({
    params: {
      country: call.country,
      data: call.data,
      examFormat: call.examFormat,
      format: call.quickFormat,
      language: call.language,
      level: skill.level,
      model: call.model,
      practitioner: call.practitioner,
      reasoning: DRAWING_REASONING,
      serviceTier: call.serviceTier,
      skill: { description: skill.description, name: skill.name },
      targetLanguage: call.targetLanguage,
      typical: skill.quickCount === 1,
      useFallback: call.useFallback,
      usedSituations: skill.usedSituations,
    },
    requests: written.requests,
  });

  return {
    skill: { ...written, quick: [...written.quick, ...drawn.flatMap((write) => write.data.items)] },
    usage: drawn.map((write) => write.usage),
  };
}

/** The questions the workflow stores: the batch and the drawings its skills asked for. */
export async function generatePlacementItemsWithDrawings(params: PlacementItemsParams) {
  const first = await generatePlacementItems(params);

  const drawn = await Promise.all(
    first.data.skills.map(async (written, index) => {
      const skill = params.skills[index];
      return skill ? drawSkill({ call: params, skill, written }) : { skill: written, usage: [] };
    }),
  );

  return {
    ...first,
    data: { skills: drawn.map((entry) => entry.skill) },
    usage: sumLanguageModelUsage([first.usage, ...drawn.flatMap((entry) => entry.usage)]),
  };
}
