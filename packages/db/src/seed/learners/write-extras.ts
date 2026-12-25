import { foundRow, tables } from "../../index";
import { daysFrom } from "../_utils/dates";
import { localizeText } from "../_utils/localize";
import { seedId } from "../_utils/seed-id";
import { type LearnerScope } from "./write-goal";

async function writeMemory({ learner, now, db, userId }: LearnerScope, goalId: string) {
  await Promise.all(
    learner.memory.map((fact, index) => {
      const id = seedId(`learner:${learner.key}:memory:${index}`);

      const data = {
        category: fact.category,
        createdAt: daysFrom(now, -index - 1),
        origin: "said" as const,
        sourceRef: { id: goalId, kind: "onboarding" },
        statement: localizeText(fact.statement, learner.wordsLanguage ?? learner.language),
        userId,
      };

      return db
        .insert(tables.memoryFacts)
        .values({ id, ...data })
        .onConflictDoUpdate({ set: data, target: tables.memoryFacts.id })
        .returning()
        .then(foundRow);
    }),
  );
}

async function writeMilestones(scope: LearnerScope) {
  const { learner, now, db, userId } = scope;

  await Promise.all(
    learner.milestones.map(({ day, key, kind, shown }) => {
      const earnedAt = daysFrom(now, day);
      const data = { earnedAt, shownAt: shown ? earnedAt : null };

      return db
        .insert(tables.milestones)
        .values({ ...data, key, kind, userId })
        .onConflictDoUpdate({
          set: data,
          target: [tables.milestones.userId, tables.milestones.kind, tables.milestones.key],
        })
        .returning()
        .then(foundRow);
    }),
  );
}

export async function writeLearnerExtras(scope: LearnerScope, goalId: string): Promise<void> {
  await Promise.all([writeMemory(scope, goalId), writeMilestones(scope)]);
}
