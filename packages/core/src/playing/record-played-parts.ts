import "server-only";
import { type TransactionClient, and } from "@zoonk/db";
import { insertLearnerAttempts } from "../learner/_utils/create-learner-attempt";
import { applyAnswerToLearnerSkill } from "../learner/_utils/update-learner-skill";
import { instrumentIdentityKey } from "../library/instruments/contract";
import {
  type InstrumentId,
  type PlayedSet,
  partSkillKey,
} from "../library/instruments/play-contract";
import { getHeard, gradePlayedParts } from "./grade-played-part";

/** Neither quick nor slow: how long a set takes says nothing about how well it's known. */
const TIME_LEFT_OUT = { durationMs: 1, expectedDurationMs: 1 };

/**
 * Internal: the caller checked `played` against the set it answers, and records each set once, in
 * the transaction that saves it. Every part becomes an attempt that reads as neither right nor
 * wrong, and each skill is reviewed once however many of its parts the set had.
 */
export async function recordPlayedParts(
  tx: TransactionClient,
  {
    answeredAt,
    instrument,
    language,
    played: { listened, parts },
    timeZone,
    userId,
  }: {
    answeredAt: Date;
    instrument: InstrumentId;
    language: string;
    played: PlayedSet;
    timeZone: string;
    userId: string;
  },
): Promise<void> {
  const bySkill = Map.groupBy(parts, (part) =>
    instrumentIdentityKey({ instrument, key: partSkillKey(part.key) }),
  );

  const skills = await tx.orm.public.Skill.where((row) =>
    and(row.identityKey.in([...bySkill.keys()]), row.language.eq(language)),
  )
    .orderBy((row) => row.id.asc())
    .select("id", "identityKey")
    .all();

  await insertLearnerAttempts(
    skills.flatMap((skill) =>
      (bySkill.get(skill.identityKey) ?? []).map((part) => ({
        answeredAt,
        input: {
          answer: { kind: "played", listened, ...part },
          graded: { durationMs: 0, isCorrect: true, score: getHeard({ listened, part }) },
          language,
          practiceQuestion: { id: part.key, kind: "lesson" as const },
          purpose: "learning" as const,
          skillId: skill.id,
          timeZone,
          userId,
        },
      })),
    ),
    tx,
  );

  for (const skill of skills) {
    const own = bySkill.get(skill.identityKey) ?? [];

    // oxlint-disable-next-line no-await-in-loop -- One skill lock at a time, in id order.
    await applyAnswerToLearnerSkill(
      {
        answer: { ...TIME_LEFT_OUT, ...gradePlayedParts({ listened, parts: own }) },
        learning: true,
        reviewedAt: answeredAt,
        skillId: skill.id,
        timeZone,
        userId,
      },
      tx,
    );
  }
}
