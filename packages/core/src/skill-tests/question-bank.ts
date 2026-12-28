import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import { type CourseLevel, type SkillTest, type TransactionClient, foundRow } from "@zoonk/db";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { seededShuffle } from "@zoonk/utils/seeded-random";
import { type Topic, courseTopics, levelKey } from "./levels";
import { type SkillTestStart, passRules } from "./skill-test-contract";

const SKILLS = 8;
const MIN_BANK = 48;
const MODES = ["reading", "listening"] as const;
export type LanguageBatch = {
  count: number;
  mode: (typeof MODES)[number];
  skillId: string;
  level: NonNullable<Extract<SkillTestStart["target"], { kind: "languageLevel" }>["level"]>;
  language: string;
  targetLanguage: string;
};
export type CourseBatch = { skillId: string; count: number; level: CourseLevel };
export type BankRequest = {
  batches: CourseBatch[];
  languageBatches: LanguageBatch[];
  scope: string;
};

function shuffled<T>(rows: T[]) {
  return seededShuffle(rows, randomUUID());
}

function spread(topics: Topic[]) {
  const groups = Array.from(Map.groupBy(topics, (topic) => topic.chapterId).values(), shuffled);
  const chosen: Topic[] = [];

  while (chosen.length < Math.min(SKILLS, topics.length)) {
    const available = groups.filter((group) => group.length > 0);
    const count = Math.min(SKILLS - chosen.length, available.length);
    const start = randomInt(available.length);

    for (let index = 0; index < count; index += 1) {
      const slot = (start + Math.floor((index * available.length) / count)) % available.length;
      const group = available[slot];

      if (group) {
        chosen.push(foundRow(group.pop()));
      }
    }
  }

  return chosen;
}

function languageSkills({ language, target }: SkillTestStart) {
  if (target.kind !== "languageLevel") {
    return [];
  }

  return MODES.map((mode) => ({
    language,
    level: target.level,
    mode,
    skillId: getHashedUuid(`test:${language}:${levelKey(target)}:${mode}`),
    targetLanguage: target.targetLanguage,
  }));
}

export async function pickBank(
  tx: TransactionClient,
  input: SkillTestStart,
  history: Pick<SkillTest, "questions">[],
) {
  const { language, target } = input;
  const scope = `${language}:${levelKey(target)}`;
  const topics = target.kind === "course" ? await courseTopics(tx, target, language) : [];
  const modes = languageSkills(input);
  const ids = [...topics, ...modes].map((topic) => topic.skillId);

  if (ids.length === 0) {
    return null;
  }

  const rows = await tx.query.items.findMany({
    columns: { id: true, skillId: true },
    where: {
      field: scope,
      format: "multipleChoice",
      heldFor: "test",
      language,
      organizationId: { isNull: true },
      retiredAt: { isNull: true },
      skillId: { in: ids },
      teamOnly: false,
    },
  });

  const seen = new Set(history.flatMap((row) => row.questions.map((question) => question.id)));
  const stored = Map.groupBy(rows, (row) => row.skillId);

  const fresh = Map.groupBy(
    rows.filter((row) => !seen.has(row.id)),
    (row) => row.skillId,
  );

  const request: BankRequest = { batches: [], languageBatches: [], scope };
  const questions: SkillTest["questions"] = [];

  const total =
    modes.length > 0 ? passRules.questionsPerSkill * modes.length : passRules.courseQuestions;

  const size = Math.min(SKILLS, ids.length);

  const ready = topics.filter(
    (topic) => (fresh.get(topic.skillId)?.length ?? 0) >= Math.ceil(total / size),
  );

  const stocked = (topic: Topic) => fresh.get(topic.skillId)?.length ?? 0;

  const skills =
    modes.length > 0
      ? modes
      : shuffled(spread(ready.length >= size ? ready : topics)).toSorted(
          (a, b) => stocked(b) - stocked(a),
        );

  for (const [index, { skillId }] of skills.entries()) {
    const needed = Math.floor(total / size) + Number(index < total % size);
    const available = fresh.get(skillId) ?? [];

    const count = Math.max(
      Math.ceil(MIN_BANK / size) - (stored.get(skillId)?.length ?? 0),
      needed - available.length,
    );

    if (count > 0) {
      if (target.kind === "course") {
        request.batches.push({ count, level: target.courseLevel, skillId });
      } else {
        request.languageBatches.push({ ...foundRow(modes[index]), count });
      }
    }

    questions.push(...shuffled(available).slice(0, needed));
  }

  return { questions: modes.length > 0 ? questions : shuffled(questions), request };
}
