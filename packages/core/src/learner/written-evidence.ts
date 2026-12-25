import "server-only";
import { type Item, type TransactionClient, foundRow, tables } from "@zoonk/db";
import { type z } from "zod";
import { readEssayContent } from "../exams/essays/_utils/essay-content";
import { type writtenAnswerSchema } from "../exams/essays/writing-contract";
import { type ClaimEvent } from "./_utils/skill-claims";
import { loadSkillSurvivors } from "./_utils/update-learner-skill";
import { type WrittenSample, loadWrittenSamples } from "./facts/written-samples";

type WrittenAnswer = z.infer<typeof writtenAnswerSchema>;

type Sample = Pick<WrittenSample, "answeredAt" | "id" | "itemId" | "localDate"> & {
  answer: {
    conditions: Pick<WrittenAnswer["conditions"], "version">;
    grade: {
      criteria: Pick<WrittenAnswer["grade"]["criteria"][number], "level">[];
      zeroReason?: string | null;
    };
  };
  prompt: { assessedSkillIds: string[] };
};

/** A zero rule's answer is never strong: the exam wouldn't read it, however good its criteria. */
function isStrong(grade: Sample["answer"]["grade"]) {
  return (
    !grade.zeroReason &&
    grade.criteria.length > 0 &&
    grade.criteria.every(({ level }) => level === "strong" || level === "complete")
  );
}

/** @internal */
export function readWritingEvidence(
  samples: Sample[],
  skillIds: ReadonlySet<string>,
): ClaimEvent[] {
  const last = new Map<string, { day: number; promptIds: Set<string>; strong: boolean }>();

  const ordered = samples.toSorted(
    (first, second) => first.answeredAt.getTime() - second.answeredAt.getTime(),
  );

  return ordered.flatMap(({ answer, answeredAt, id, itemId, localDate, prompt }) => {
    if (answer.conditions.version !== "firstDraft") {
      return [];
    }

    return prompt.assessedSkillIds.flatMap((skillId): ClaimEvent[] => {
      if (!skillIds.has(skillId)) {
        return [];
      }

      const previous = last.get(skillId);
      const day = localDate.getTime();

      if (previous?.promptIds.has(itemId)) {
        return [];
      }

      const promptIds = previous?.promptIds ?? new Set<string>();
      promptIds.add(itemId);

      if (previous && previous.day >= day) {
        return [];
      }

      const strong = isStrong(answer.grade);
      last.set(skillId, { day, promptIds, strong });

      const strongClaim = previous?.strong ? "confirmed" : "toConfirm";

      return [
        {
          at: answeredAt,
          attemptId: id,
          claim: strong ? strongClaim : "gap",
          kind: "writing",
          skillId,
        },
      ];
    });
  });
}

async function loadResolvedEvidence({
  examBlueprintId,
  skillIds,
  tx,
  userId,
}: {
  examBlueprintId: string | null;
  skillIds: ReadonlySet<string>;
  tx: TransactionClient;
  userId: string;
}) {
  if (skillIds.size === 0) {
    return null;
  }

  const samples = await loadWrittenSamples({
    scope: { examBlueprintId, firstDraft: true },
    tx,
    userId,
  });

  if (samples.length === 0) {
    return null;
  }

  const ids = new Set([...skillIds, ...samples.flatMap(({ prompt }) => prompt.assessedSkillIds)]);
  const survivorOf = await loadSkillSurvivors([...ids], tx);

  const resolved = samples.map(({ prompt, ...sample }) => ({
    ...sample,
    prompt: { assessedSkillIds: [...new Set(prompt.assessedSkillIds.map((id) => survivorOf(id)))] },
  }));

  const requested = Map.groupBy(skillIds, survivorOf);
  const events = readWritingEvidence(resolved, new Set(requested.keys()));
  return { events, requested };
}

export async function loadWritingEvidence(
  input: Parameters<typeof loadResolvedEvidence>[0],
): Promise<ClaimEvent[]> {
  const resolved = await loadResolvedEvidence(input);

  if (!resolved) {
    return [];
  }

  return resolved.events.flatMap((event) =>
    (resolved.requested.get(event.skillId) ?? []).map((skillId) => ({ ...event, skillId })),
  );
}

export async function creditWrittenSkills({
  attemptId,
  conditions,
  grade,
  item,
  tx,
}: {
  attemptId: string;
  conditions: WrittenAnswer["conditions"];
  grade: WrittenAnswer["grade"];
  item: Item;
  tx: TransactionClient;
}): Promise<void> {
  const writing = readEssayContent(item)?.writing;

  if (!writing || conditions.version !== "firstDraft") {
    return;
  }

  const attempt = foundRow(
    await tx.query.attempts.findFirst({
      columns: { answeredAt: true, userId: true },
      where: { id: attemptId },
    }),
  );

  const evidence = await loadResolvedEvidence({
    examBlueprintId: item.examBlueprintId,
    skillIds: new Set(writing.assessedSkillIds),
    tx,
    userId: attempt.userId,
  });

  if (!evidence) {
    return;
  }

  await Promise.all(
    evidence.events.flatMap((entry) => {
      if (entry.kind !== "writing" || entry.attemptId !== attemptId) {
        return [];
      }

      const developing = isStrong(grade) ? "solid" : "learning";
      const state = entry.claim === "confirmed" ? "mastered" : developing;
      const data = { lastReviewedAt: attempt.answeredAt, state } as const;

      return [
        tx
          .insert(tables.learnerSkills)
          .values({ ...data, skillId: entry.skillId, userId: attempt.userId })
          .onConflictDoUpdate({
            set: data,
            target: [tables.learnerSkills.userId, tables.learnerSkills.skillId],
          }),
      ];
    }),
  );
}
