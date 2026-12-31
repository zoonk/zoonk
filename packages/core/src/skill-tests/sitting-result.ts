import "server-only";
import { db } from "@zoonk/db";
import { courseTopics, progress, targetOf } from "./levels";
import { type State } from "./sitting-state";
import { type SkillTestResult, passRules } from "./skill-test-contract";

export function scoreSitting({ sitting, byItem, writing, speaking }: State) {
  const right = sitting.questions.filter(({ id }) => byItem.get(id)?.isCorrect);
  const skills: SkillTestResult["skills"] = [];

  if (sitting.kind === "course") {
    return { passed: right.length >= passRules.course, right: right.length, skills };
  }

  const reading = right.filter((row) => row.skillId === sitting.questions[0]?.skillId).length;

  if (reading < passRules.reading) {
    skills.push("reading");
  }

  if (right.length - reading < passRules.listening) {
    skills.push("listening");
  }

  if (!writing?.isCorrect) {
    skills.push("writing");
  }

  if (!speaking?.isCorrect) {
    skills.push("speaking");
  }

  return { passed: skills.length === 0, right: right.length, skills };
}

export async function getResult(state: State): Promise<SkillTestResult | null> {
  const { sitting, byItem } = state;
  const { userId, kind, key, finishedAt, language } = sitting;

  if (!finishedAt) {
    return null;
  }

  if (sitting.passed) {
    const earned = await db.query.certificates.findFirst({
      columns: { id: true },
      where: { key, kind, userId },
    });

    return {
      goalId: null,
      passed: true,
      retryAt: null,
      score: null,
      skillId: earned?.id ?? null,
      skills: [],
      testedAt: finishedAt.toISOString(),
      topics: [],
    };
  }

  const target = targetOf(sitting);
  const { right, skills } = scoreSitting(state);

  const history = await db.query.skillTests.findMany({
    columns: { finishedAt: true, id: true, key: true, kind: true, passed: true },
    orderBy: { startedAt: "desc" },
    where: { finishedAt: { lte: finishedAt }, key, kind, userId },
  });

  const missed = new Set(
    sitting.questions
      .filter((question) => !byItem.get(question.id)?.isCorrect)
      .map((question) => question.skillId),
  );

  const [topics, goal] = await Promise.all([
    target.kind === "course" ? courseTopics(db, target, language) : [],
    db.query.goals.findFirst({
      columns: { id: true },
      where: {
        status: "active",
        userId,
        ...(target.kind === "course"
          ? { primaryCourseId: target.courseId }
          : { primaryCourse: { targetLanguage: target.targetLanguage } }),
      },
    }),
  ]);

  return {
    goalId: goal?.id ?? null,
    passed: false,
    retryAt: progress(history, target).retryAt,
    score:
      target.kind === "course"
        ? { questions: sitting.asked, right, toPass: passRules.course }
        : null,
    skillId: null,
    skills,
    testedAt: null,
    topics: topics.filter((topic) => missed.has(topic.skillId)),
  };
}
