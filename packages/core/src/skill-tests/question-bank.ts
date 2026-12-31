import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import {
  type CourseLevel,
  type Item,
  type SkillTest,
  type TransactionClient,
  foundRow,
} from "@zoonk/db";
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
export type CourseBatch = { skillId: string; count: number; choices: number; level: CourseLevel };
export type BankRequest = {
  reservationId?: string;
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

type Row = Pick<Item, "skillId" | "id" | "field" | "format">;
const TASKS = 2;
const BANK_COPIES = 2;

function courseQuestions({
  topics,
  request,
  level,
  fresh,
  stored,
}: {
  topics: Topic[];
  request: BankRequest;
  level: CourseLevel;
  fresh: Map<string, Row[]>;
  stored: Map<string, Row[]>;
}) {
  const { scope } = request;
  const questions: Row[] = [];
  const choice = (row: Row) => row.format === "multipleChoice" && row.field === scope;

  const pool = (skillId: string) => {
    const available = fresh.get(skillId) ?? [];
    const choices = available.filter((row) => choice(row));
    const tasks = available.filter((row) => row.format !== "multipleChoice");

    const fallback = available.filter(
      (row) => row.format === "multipleChoice" && row.field !== scope,
    );

    const bank = stored.get(skillId) ?? [];
    const bankChoices = bank.filter((row) => choice(row)).length;
    return { bankChoices, bankTasks: bank.length - bankChoices, choices, fallback, tasks };
  };

  const pools = new Map(topics.map((topic) => [topic.skillId, pool(topic.skillId)]));

  const stock = (topic: Topic) => {
    const { choices, tasks, fallback } = foundRow(pools.get(topic.skillId));
    return Math.min(choices.length, (tasks.length + fallback.length) / TASKS);
  };

  const ready = topics.filter((topic) => stock(topic) >= 1);

  const skills = shuffled(spread(ready.length >= SKILLS ? ready : topics)).toSorted(
    (first, second) => stock(second) - stock(first),
  );

  for (const [index, topic] of skills.entries()) {
    const { skillId } = topic;
    const groups = Math.floor(SKILLS / skills.length) + Number(index < SKILLS % skills.length);
    const { choices, tasks, fallback, bankChoices, bankTasks } = foundRow(pools.get(skillId));
    const neededChoices = Math.max(0, BANK_COPIES * groups - bankChoices, groups - choices.length);

    const neededTasks = Math.max(
      0,
      BANK_COPIES * TASKS * groups - bankTasks,
      TASKS * groups - tasks.length - fallback.length,
    );

    const count = neededChoices + neededTasks;

    if (count > 0) {
      request.batches.push({ choices: neededChoices, count, level, skillId });
    }

    questions.push(
      ...shuffled(choices).slice(0, groups),
      ...[...shuffled(tasks), ...shuffled(fallback)].slice(0, groups * TASKS),
    );
  }

  return shuffled(questions);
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
    columns: { field: true, format: true, id: true, skillId: true },
    where: {
      field: { in: modes.length > 0 ? [scope] : [scope, `${scope}:fallback`] },
      format: {
        in:
          modes.length > 0
            ? ["multipleChoice"]
            : ["multipleChoice", "typed", "numeric", "order", "matchPairs"],
      },
      heldFor: "test",
      language,
      organizationId: { isNull: true },
      retiredAt: { isNull: true },
      skillId: { in: ids },
      teamOnly: false,
    },
  });

  const seen = new Set(history.flatMap((row) => row.questions.map((question) => question.id)));
  const request: BankRequest = { batches: [], languageBatches: [], scope };
  const questions: SkillTest["questions"] = [];
  const stored = Map.groupBy(rows, (row) => row.skillId);

  const fresh = Map.groupBy(
    rows.filter((row) => !seen.has(row.id)),
    (row) => row.skillId,
  );

  if (target.kind === "languageLevel") {
    for (const mode of modes) {
      const available = fresh.get(mode.skillId) ?? [];

      const count = Math.max(
        MIN_BANK / modes.length - (stored.get(mode.skillId)?.length ?? 0),
        passRules.questionsPerSkill - available.length,
      );

      if (count > 0) {
        request.languageBatches.push({ ...mode, count });
      }

      questions.push(...shuffled(available).slice(0, passRules.questionsPerSkill));
    }
  } else {
    questions.push(
      ...courseQuestions({ fresh, level: target.courseLevel, request, stored, topics }),
    );
  }

  return { questions: questions.map(({ id, skillId }) => ({ id, skillId })), request };
}
