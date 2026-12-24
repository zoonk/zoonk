import { type MasteryState, type TransactionClient, and, prisma } from "@zoonk/db";
import { type SessionAnswer } from "./session-answers";

export async function loadBlockSkillStates({
  db = prisma,
  answers,
  userId,
}: {
  db?: TransactionClient;
  answers: readonly SessionAnswer[];
  userId: string;
}) {
  const skillIds = [
    ...new Set(answers.flatMap((answer) => (answer.skillId ? [answer.skillId] : []))),
  ];

  const rows = await db.orm.public.LearnerSkill.where((row) =>
    and(row.skillId.in(skillIds), row.userId.eq(userId)),
  )
    .select("skillId", "state")
    .all();

  return Object.fromEntries(rows.map((row): [string, MasteryState] => [row.skillId, row.state]));
}
