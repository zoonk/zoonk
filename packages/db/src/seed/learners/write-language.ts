import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { foundRow, tables } from "../../index";
import { daysFrom } from "../_utils/dates";
import { SEED_PROVENANCE } from "../_utils/provenance";
import { seedId } from "../_utils/seed-id";
import { type LearnerScope } from "./write-goal";

type LanguageScope = LearnerScope & { goalId: string; language: string };

async function writeLevels({ language, learner, db, userId }: LanguageScope) {
  const levels = learner.languageHistory?.levels ?? [];

  await Promise.all(
    levels.map((level) => {
      const data = { score: level.score, startScore: level.start };

      return db
        .insert(tables.languageSkillLevels)
        .values({ ...data, language, skill: level.skill, userId })
        .onConflictDoUpdate({
          set: data,
          target: [
            tables.languageSkillLevels.userId,
            tables.languageSkillLevels.language,
            tables.languageSkillLevels.skill,
          ],
        })
        .returning()
        .then(foundRow);
    }),
  );
}

async function writeWords({ language, learner, now, db, userId }: LanguageScope) {
  const words = learner.languageHistory?.words ?? [];

  await Promise.all(
    words.map((word) => {
      const wordId = seedId(`word:${language}:${word.text}`);
      const learnedAt = daysFrom(now, word.day);

      const data = {
        dueOn: learner.languageHistory?.schedulesWords
          ? getDateInTimeZone({ date: daysFrom(learnedAt, 1), timeZone: learner.timeZone })
          : null,
        language,
        learnedAt,
        text: word.text,
      };

      return db
        .insert(tables.learnerWords)
        .values({ ...data, userId, wordId })
        .onConflictDoUpdate({
          set: data,
          target: [tables.learnerWords.userId, tables.learnerWords.wordId],
        })
        .returning()
        .then(foundRow);
    }),
  );
}

async function writeScenarios({ learner, lookup, db }: LanguageScope) {
  const scenarios = learner.languageHistory?.scenarios ?? [];

  await Promise.all(
    scenarios.map((scenario) => {
      const chapterId = lookup.chapter(scenario.chapter).id;
      const data = { content: scenario.content, ...SEED_PROVENANCE };

      return db
        .insert(tables.conversationScenarios)
        .values({ ...data, chapterId, level: scenario.level })
        .onConflictDoUpdate({
          set: data,
          target: [
            tables.conversationScenarios.chapterId,
            tables.conversationScenarios.level,
            tables.conversationScenarios.targetRegion,
          ],
        })
        .returning()
        .then(foundRow);
    }),
  );
}

async function writeConversations(scope: LanguageScope) {
  const { goalId, language, learner, lookup, now, db, userId } = scope;
  const history = learner.languageHistory;

  await Promise.all(
    (history?.conversations ?? []).map((call, index) => {
      const id = seedId(`learner:${learner.key}:conversation:${index}`);
      const chapter = lookup.chapter(call.chapter);

      const scenario = history?.scenarios.find(
        (item) => item.chapter === call.chapter && item.level === call.level,
      );

      const endedAt = daysFrom(now, call.day);

      const data = {
        chapterId: chapter.id,
        endedAt,
        feedback: call.feedback,
        goalId,
        kind: call.kind,
        language: learner.language,
        level: call.level,
        minutes: call.minutes,
        scenario: scenario?.content ?? {},
        spoke: true,
        spokenSeconds: call.spokenSeconds,
        startedAt: new Date(endedAt.getTime() - call.minutes * MS_PER_MINUTE),
        status: "completed" as const,
        targetLanguage: language,
        titleSnapshot: chapter.title,
        unitEvidence: call.unitEvidence,
        userId,
        ...SEED_PROVENANCE,
        generatedAt: endedAt,
      };

      return db
        .insert(tables.languageConversations)
        .values({ id, ...data })
        .onConflictDoUpdate({ set: data, target: tables.languageConversations.id })
        .returning()
        .then(foundRow);
    }),
  );
}

async function writePattern({ language, learner, now, db, userId }: LanguageScope) {
  const pattern = learner.languageHistory?.pattern;

  if (!pattern) {
    return;
  }

  const id = seedId(`learner:${learner.key}:pattern`);

  const data = {
    content: pattern.content,
    createdAt: daysFrom(now, pattern.day),
    kind: "pattern" as const,
    language,
    mistakeIds: pattern.mistakes.map((key) => seedId(`learner:${learner.key}:mistake:${key}`)),
    title: pattern.title,
    userId,
    ...SEED_PROVENANCE,
  };

  await db
    .insert(tables.mistakePatterns)
    .values({ id, ...data })
    .onConflictDoUpdate({ set: data, target: tables.mistakePatterns.id });
}

/** Writes the units' call scenarios too, so tests and screenshots never wait for a model. */
export async function writeLanguageHistory(scope: LearnerScope & { goalId: string }) {
  const language = scope.learner.goal.course.targetLanguage;

  if (!scope.learner.languageHistory || !language) {
    return;
  }

  const languageScope = { ...scope, language };

  await Promise.all([
    writeLevels(languageScope),
    writeWords(languageScope),
    writeScenarios(languageScope),
    writePattern(languageScope),
  ]);

  await writeConversations(languageScope);
}
