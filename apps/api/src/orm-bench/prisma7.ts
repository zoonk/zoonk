// @ts-nocheck
import { prisma as db } from "@zoonk/db";
const visible = { OR: [{ attemptId: null }, { attempt: { mockExamId: null } }, { attempt: { mockExam: { status: "finished" } } }] };
export const reads = {
  activeBlock: (i) => db.studySessionBlock.findFirst({ orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { id: true, kind: true, payload: true, position: true, status: true }, where: { kind: "checkpoint", payload: { equals: i.plan, path: ["planItemId"] }, session: { goalId: i.goal, userId: i.user }, status: { in: ["active", "completed"] } } }),
  courseOutline: async (i) => { const c = await db.course.findUnique({ select: { courseChapters: { orderBy: { position: "asc" }, select: { chapter: { select: { id: true, lessons: { orderBy: { position: "asc" }, select: { lesson: { select: { description: true, id: true, title: true } }, position: true } }, title: true } }, position: true } }, id: true, title: true }, where: { id: i.course } }); return { chapters: c.courseChapters, id: c.id, title: c.title }; },
  goalsOfLearner: (i) => db.goal.findMany({ orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { createdAt: true, id: true, kind: true, status: true, title: true }, where: { userId: i.user } }),
  openGoals: (i) => db.goal.count({ where: { status: "active", userId: i.user } }),
  planByGoal: (i) => db.plan.findUnique({ select: { graph: true, id: true, settings: true }, where: { goalId: i.goal } }),
  planItems: (i) => db.plan.findUnique({ select: { id: true, items: { orderBy: { position: "asc" }, select: { id: true, kind: true, lesson: { select: { id: true, title: true } }, position: true, skill: { select: { id: true, name: true } }, status: true } } }, where: { id: i.plan } }),
  skillsByIds: (i) => db.skill.findMany({ orderBy: { id: "asc" }, select: { description: true, id: true, language: true, name: true }, where: { id: { in: i.skills } } }),
  usageSum: async (i) => { const r = await db.usageRecord.aggregate({ _count: true, _sum: { costMicros: true }, where: { createdAt: { gt: new Date("2020-01-01") }, sponsorOrganizationId: null, userId: i.user } }); return { micros: Number(r._sum.costMicros ?? 0), n: r._count }; },
  userById: (i) => db.user.findUnique({ select: { createdAt: true, email: true, id: true, image: true, isAnonymous: true, name: true, updatedAt: true, username: true }, where: { id: i.user } }),
  visibleMistakes: (i) => db.mistake.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { createdAt: true, id: true, skillId: true, snapshot: true, status: true }, where: { ...visible, status: "open", userId: i.user } }),
};
