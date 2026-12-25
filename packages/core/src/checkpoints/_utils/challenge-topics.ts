import "server-only";
import { type StudySessionBlock, db } from "@zoonk/db";
import { type BlockPayload, getBlockItemIds, readBlockPayload } from "../../sessions/block-payload";
import { loadSkillSubjects } from "../../view-models/syllabus/_utils/load-syllabus";
import { type ChallengeTopic } from "../challenge-contract";
import { type FightPreview } from "./fight-preview";
import { type OwnedChallenge } from "./owned-challenge";

async function loadPayloadSkillIds(payload: BlockPayload): Promise<string[]> {
  const itemIds = getBlockItemIds(payload);

  if (itemIds.length === 0) {
    return payload.skillIds;
  }

  const items = await db.query.items.findMany({
    columns: { skillId: true },
    where: { id: { in: [...itemIds] } },
  });

  const asked = new Set(items.map((item) => item.skillId));
  return payload.skillIds.filter((skillId) => asked.has(skillId));
}

async function nameSkills(skillIds: readonly string[]): Promise<Map<string, string>> {
  const skills = await db.query.skills.findMany({
    columns: { id: true, name: true },
    where: { id: { in: [...skillIds] } },
  });

  return new Map(skills.map((skill) => [skill.id, skill.name]));
}

export async function loadChallengeTopics({
  block,
  call,
  challenge,
  preview,
}: {
  block: Pick<StudySessionBlock, "payload"> | null;
  call: boolean;
  challenge: OwnedChallenge;
  preview: FightPreview | null;
}): Promise<ChallengeTopic[]> {
  if (call) {
    return [];
  }

  const [skillIds, subjects] = await Promise.all([
    block ? loadPayloadSkillIds(readBlockPayload(block)) : (preview?.skillIds ?? []),
    loadSkillSubjects(challenge.goal),
  ]);

  const names = await nameSkills(skillIds);

  return skillIds.flatMap((skillId) => {
    const name = names.get(skillId);
    return name ? [{ name, subject: subjects.get(skillId) ?? null }] : [];
  });
}
