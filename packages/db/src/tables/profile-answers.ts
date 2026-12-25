import { sql } from "drizzle-orm";
import {
  foreignKey,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { appNow } from "./column-types";
import { learnerConditionKind, memoryOrigin, profileAnswerOutcome, profileQuestion } from "./enums";

/**
 * Records the version answered or declined; the answer lives in memory, conditions, sayings or the
 * address form. `noticed`: read from the learner's goals, not given by them.
 */
export const profileAnswers = pgTable(
  "profile_answers",
  {
    answeredAt: timestamp("answered_at", { precision: 3 }).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    origin: memoryOrigin().default("said").notNull(),
    outcome: profileAnswerOutcome().notNull(),
    question: profileQuestion().notNull(),
    userId: uuid("user_id").notNull(),
    version: integer().notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "profile_answers_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("profile_answers_user_id_question_key").on(t.userId, t.question),
  ],
);
export type ProfileAnswer = typeof profileAnswers.$inferSelect;

/** Consent-only health data, excluded from ordinary learning-profile reads. */
export const learnerConditions = pgTable(
  "learner_conditions",
  {
    condition: learnerConditionKind().notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    note: text(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "learner_conditions_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("learner_conditions_user_id_condition_key").on(t.userId, t.condition),
  ],
);
export type LearnerCondition = typeof learnerConditions.$inferSelect;
