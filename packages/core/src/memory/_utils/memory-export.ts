import { prisma } from "@zoonk/db";
import { readLearningProfile } from "../../learner/facts/learning-profile";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type MemoryExport } from "../memory-contract";
import { toMemoryFactView } from "./memory-fact-view";

export async function loadMemoryExport(userId: string): Promise<MemoryExport> {
  const [profile, facts, now] = await Promise.all([
    readLearningProfile(userId),
    prisma.orm.public.MemoryFact.where({ userId })
      .orderBy([(row) => row.createdAt.asc(), (row) => row.id.asc()])
      .all(),
    getRequestInstant(),
  ]);

  return {
    enabled: profile?.memoryEnabled ?? true,
    exportedAt: now,
    facts: facts.map((fact) => ({
      ...toMemoryFactView(fact),
      deletedAt: fact.deletedAt,
      lastUsedAt: fact.lastUsedAt,
      profileAnswer: fact.profileAnswer,
      status: fact.status,
      supersededById: fact.supersededById,
    })),
    // Always empty: apps built from v2.13.0 read it.
    insights: [],
  };
}
