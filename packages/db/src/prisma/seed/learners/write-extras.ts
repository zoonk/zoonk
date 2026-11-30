import { daysFrom } from "../_utils/dates";
import { localizeText } from "../_utils/localize";
import { SEED_PROVENANCE } from "../_utils/provenance";
import { seedId } from "../_utils/seed-id";
import { type LearnerScope, planItemId } from "./write-goal";

const NOTICED_CONFIDENCE = 0.8;

async function writeMemory({ learner, now, prisma, userId }: LearnerScope, goalId: string) {
  await Promise.all(
    learner.memory.map((fact, index) => {
      const id = seedId(`learner:${learner.key}:memory:${index}`);

      const data = {
        category: fact.category,
        confidence: fact.origin === "noticed" ? NOTICED_CONFIDENCE : null,
        createdAt: daysFrom(now, -index - 1),
        origin: fact.origin,
        sourceRef:
          fact.origin === "said"
            ? { id: goalId, kind: "onboarding" }
            : { id: null, kind: "session" },
        statement: localizeText(fact.statement, learner.wordsLanguage ?? learner.language),
        userId,
        ...(fact.origin === "noticed" ? SEED_PROVENANCE : {}),
      };

      return prisma.memoryFact.upsert({ create: { id, ...data }, update: data, where: { id } });
    }),
  );
}

function findBossItemId(scope: LearnerScope, day: number): string | null {
  const { goal } = scope.learner;
  const position = goal.plan.items.findIndex((item) => item.kind === "boss" && item.day === day);

  return position === -1 ? null : planItemId(scope.learner, goal, position);
}

async function writeMilestones(scope: LearnerScope) {
  const { learner, now, prisma, userId } = scope;

  await Promise.all(
    learner.milestones.map((milestone) => {
      const earnedAt = daysFrom(now, milestone.day);
      const data = { earnedAt, shownAt: milestone.shown ? earnedAt : null };

      const boss =
        milestone.bossDay === undefined ? null : findBossItemId(scope, milestone.bossDay);

      const key = boss ? `${milestone.key}:${boss}` : milestone.key;

      return prisma.milestone.upsert({
        create: { ...data, key, kind: milestone.kind, userId },
        update: data,
        where: { userMilestone: { key, kind: milestone.kind, userId } },
      });
    }),
  );
}

export async function writeLearnerExtras(scope: LearnerScope, goalId: string): Promise<void> {
  await Promise.all([writeMemory(scope, goalId), writeMilestones(scope)]);
}
