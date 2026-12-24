// @ts-nocheck
import { and, asc, count, desc, eq, gt, isNull, sql, sum } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { relations } from "@zoonk/db/drizzle/relations";
import * as s from "@zoonk/db/drizzle/schema";
import { newPool } from "./pool";
const db = drizzle({ client: newPool(), jit: true, relations }); const p = sql.placeholder; const SINCE = new Date("2020-01-01");
const once = (n, make) => { let q; return (i) => (q ??= make().prepare(n)).execute(i); };
const q = {
  activeBlock: once("activeBlock", () => db.query.studySessionBlocks.findFirst({ columns: { id: true, kind: true, payload: true, position: true, status: true }, orderBy: { createdAt: "desc", id: "desc" }, where: { RAW: (t) => sql`${t.payload} #>> '{planItemId}' = ${p("plan")}`, kind: "checkpoint", status: { in: ["active", "completed"] }, studySession: { goalId: p("goal"), userId: p("user") } } })),
  courseOutline: once("courseOutline", () => db.query.courses.findFirst({ columns: { id: true, title: true }, where: { id: p("course") }, with: { courseChapters: { columns: { position: true }, orderBy: { position: "asc" }, with: { libraryChapter: { columns: { id: true, title: true }, with: { chapterLessons: { columns: { position: true }, orderBy: { position: "asc" }, with: { libraryLesson: { columns: { description: true, id: true, title: true } } } } } } } } } })),
  goalsOfLearner: once("goalsOfLearner", () => db.select({ createdAt: s.goals.createdAt, id: s.goals.id, kind: s.goals.kind, status: s.goals.status, title: s.goals.title }).from(s.goals).where(eq(s.goals.userId, p("user"))).orderBy(desc(s.goals.createdAt), desc(s.goals.id))),
  openGoals: once("openGoals", () => db.select({ n: count() }).from(s.goals).where(and(eq(s.goals.userId, p("user")), eq(s.goals.status, "active")))),
  planByGoal: once("planByGoal", () => db.select({ graph: s.plans.graph, id: s.plans.id, settings: s.plans.settings }).from(s.plans).where(eq(s.plans.goalId, p("goal"))).limit(1)),
  planItems: once("planItems", () => db.query.plans.findFirst({ columns: { id: true }, where: { id: p("plan") }, with: { planItems: { columns: { id: true, kind: true, position: true, status: true }, orderBy: { position: "asc" }, with: { libraryLesson: { columns: { id: true, title: true } }, skill: { columns: { id: true, name: true } } } } } })),
  skillsByIds: once("skillsByIds", () => db.select({ description: s.skills.description, id: s.skills.id, language: s.skills.language, name: s.skills.name }).from(s.skills).where(sql`${s.skills.id} = any(${p("skills")}::uuid[])`).orderBy(asc(s.skills.id))),
  usageSum: once("usageSum", () => db.select({ micros: sum(s.usageRecords.costMicros), n: count() }).from(s.usageRecords).where(and(eq(s.usageRecords.userId, p("user")), isNull(s.usageRecords.sponsorOrganizationId), gt(s.usageRecords.createdAt, SINCE)))),
  userById: once("userById", () => db.select({ createdAt: s.users.createdAt, email: s.users.email, id: s.users.id, image: s.users.image, isAnonymous: s.users.isAnonymous, name: s.users.name, updatedAt: s.users.updatedAt, username: s.users.username }).from(s.users).where(eq(s.users.id, p("user"))).limit(1)),
  visibleMistakes: once("visibleMistakes", () => db.query.mistakes.findMany({ columns: { createdAt: true, id: true, skillId: true, snapshot: true, status: true }, orderBy: { createdAt: "asc", id: "asc" }, where: { OR: [{ attemptId: { isNull: true } }, { attempt: { mockExamId: { isNull: true } } }, { attempt: { mockExam: { status: "finished" } } }], status: "open", userId: p("user") } })),
};
export const reads = {
  activeBlock: async (i) => (await q.activeBlock(i)) ?? null,
  courseOutline: async (i) => { const c = await q.courseOutline(i); return { chapters: c.courseChapters.map((x) => ({ chapter: { id: x.libraryChapter.id, lessons: x.libraryChapter.chapterLessons.map((y) => ({ lesson: y.libraryLesson, position: y.position })), title: x.libraryChapter.title }, position: x.position })), id: c.id, title: c.title }; },
  goalsOfLearner: q.goalsOfLearner, openGoals: async (i) => (await q.openGoals(i))[0].n, planByGoal: async (i) => (await q.planByGoal(i))[0],
  planItems: async (i) => { const r = await q.planItems(i); return { id: r.id, items: r.planItems.map(({ libraryLesson, ...t }) => ({ ...t, lesson: libraryLesson })) }; }, skillsByIds: q.skillsByIds,
  usageSum: async (i) => { const [r] = await q.usageSum(i); return { micros: Number(r.micros ?? 0), n: r.n }; }, userById: async (i) => (await q.userById(i))[0], visibleMistakes: q.visibleMistakes,
};
