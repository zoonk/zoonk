import "server-only";
import { generateConversationScenario } from "@zoonk/ai/tasks/language/conversation-scenario";
import { checkScenarioText } from "@zoonk/ai/tasks/language/scenario-text";
import { generateSpeakingMockScenario } from "@zoonk/ai/tasks/language/speaking-mock-scenario";
import { db, tables } from "@zoonk/db";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { toProvenanceData } from "../../../library/_utils/library-rows";
import { type ScenarioUnit } from "../call-writing-contract";
import {
  type SpeakingMockExam,
  type SpeakingMockScenario,
  speakingMockScenarioSchema,
} from "../conversation-contract";
import { SPEAKING_MOCK_MINUTES } from "../speaking-mock-format";
import { findUnitScenario } from "./unit-scenario";

export function checkedScenario(data: Parameters<typeof checkScenarioText>[0]) {
  const { remaining, scenario } = checkScenarioText(data);

  if (remaining.length > 0) {
    throw new Error("The scenario has formatting that would show as text.");
  }

  return scenario;
}

export function toScenarioUnit(unit: ScenarioUnit): ScenarioUnit {
  const { description, id, language, objectives, targetLanguage, title } = unit;
  return { description, id, language, objectives, targetLanguage, title };
}

/** Workflow only: a request reads the saved scenario and asks for this when it's missing. */
export async function writeUnitScenario({
  level,
  targetRegion,
  unit,
  userId,
}: {
  level: CefrLevel;
  targetRegion: string;
  unit: ScenarioUnit;
  userId: string;
}): Promise<void> {
  if (await findUnitScenario({ chapterId: unit.id, level, targetRegion })) {
    return;
  }

  const { data, provenance } = await generateConversationScenario({
    analytics: { contentScope: "shared", distinctId: userId },
    canDo: unit.objectives,
    learnerLanguage: unit.language,
    level,
    targetLanguage: unit.targetLanguage,
    targetRegion: targetRegion || null,
    unitDescription: unit.description,
    unitTitle: unit.title,
  });

  const content = checkedScenario(data);
  const saved = { content, ...toProvenanceData(provenance) };

  await db
    .insert(tables.conversationScenarios)
    .values({ ...saved, chapterId: unit.id, level, targetRegion })
    .onConflictDoUpdate({
      set: saved,
      target: [
        tables.conversationScenarios.chapterId,
        tables.conversationScenarios.level,
        tables.conversationScenarios.targetRegion,
      ],
    });
}

export async function getSpeakingMockScenario({
  exam,
  goalId,
  language,
  level,
  targetLanguage,
  userId,
}: {
  exam: SpeakingMockExam;
  goalId: string;
  language: string;
  level: CefrLevel;
  targetLanguage: string;
  userId: string;
}): Promise<SpeakingMockScenario> {
  const { data } = await generateSpeakingMockScenario({
    analytics: { contentScope: "personal", distinctId: userId, goalId },
    exam,
    learnerLanguage: language,
    level,
    minutes: SPEAKING_MOCK_MINUTES,
    targetLanguage,
  });

  return speakingMockScenarioSchema.parse({ ...checkedScenario(data), exam });
}
