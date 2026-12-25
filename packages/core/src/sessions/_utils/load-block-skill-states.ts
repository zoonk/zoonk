import { type MasteryState, type TransactionClient, db } from "@zoonk/db";
import { type SessionAnswer } from "./session-answers";

export async function loadBlockSkillStates({
  db: client = db,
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

  const rows = await client.query.learnerSkills.findMany({
    columns: { skillId: true, state: true },
    where: { skillId: { in: [...skillIds] }, userId },
  });

  return Object.fromEntries(rows.map((row): [string, MasteryState] => [row.skillId, row.state]));
}
