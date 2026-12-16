import "server-only";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { readCallAvailability } from "./call-availability";
import { findUnitScenario } from "./unit-scenario";

type PracticeScenarioKey = { chapterId: string; level: CefrLevel; targetRegion: string };

async function findCharacter(where: PracticeScenarioKey) {
  const scenario = await findUnitScenario(where);
  return scenario ? { name: scenario.character.name, role: scenario.character.role } : null;
}

export async function loadCallLengths() {
  const { call } = await readCallAvailability();
  return call;
}

export async function loadPracticeCall(where: PracticeScenarioKey) {
  const [character, lengths] = await Promise.all([findCharacter(where), loadCallLengths()]);

  return { character, ...lengths };
}
