// @ts-nocheck
import { and, or, param, preparedRead, prisma } from "@zoonk/db";
const m = prisma.orm.public; const U = param.uuid; const SINCE = new Date("2020-01-01");
const visible = (x) => or(x.attemptId.isNull(), x.attempt.some({ mockExamId: null }), x.attempt.some((a) => a.mockExam.some({ status: "finished" })));
const activeBlock = preparedRead({ goal: U, plan: param.text, user: U }, (v) => m.StudySessionBlock.where((b, t) => and(b.kind.eq("checkpoint"), t.fns.raw`(${b.payload} #>> '{planItemId}') = ${v.plan}`.returns("pg/bool@1"), b.session.some((s) => and(s.goalId.eq(v.goal), s.userId.eq(v.user))), b.status.in(["active", "completed"]))).orderBy([(b) => b.createdAt.desc(), (b) => b.id.desc()]).select("id", "kind", "status", "position", "payload").prepared.first());
const courseOutline = preparedRead({ course: U }, (v) => m.Course.where({ id: v.course }).select("id", "title").include("courseChapters", (cc) => cc.orderBy((x) => x.position.asc()).select("position").include("chapter", (ch) => ch.select("id", "title").include("lessons", (cl) => cl.orderBy((x) => x.position.asc()).select("position").include("lesson", (l) => l.select("id", "title", "description"))))).prepared.first());
const goalsOfLearner = preparedRead({ user: U }, (v) => m.Goal.where({ userId: v.user }).orderBy([(g) => g.createdAt.desc(), (g) => g.id.desc()]).select("id", "title", "kind", "status", "createdAt").prepared.all());
const openGoals = preparedRead({ user: U }, (v) => m.Goal.where({ status: "active", userId: v.user }).prepared.aggregate((g) => ({ n: g.count() })));
const planByGoal = preparedRead({ goal: U }, (v) => m.Plan.where({ goalId: v.goal }).select("id", "graph", "settings").prepared.first());
const planItems = preparedRead({ plan: U }, (v) => m.Plan.where({ id: v.plan }).select("id").include("items", (t) => t.orderBy((x) => x.position.asc()).select("id", "kind", "status", "position").include("lesson", (l) => l.select("id", "title")).include("skill", (s) => s.select("id", "name"))).prepared.first());
const skillsByIds = preparedRead({ skills: param.uuids }, (v) => m.Skill.where((s) => s.id.in(v.skills)).orderBy((s) => s.id.asc()).select("id", "name", "description", "language").prepared.all());
const usageSum = preparedRead({ since: param.date, user: U }, (v) => m.UsageRecord.where({ sponsorOrganizationId: null, userId: v.user }).where((r) => r.createdAt.gt(v.since)).prepared.aggregate((t) => ({ micros: t.sum("costMicros"), n: t.count() })));
const userById = preparedRead({ user: U }, (v) => m.User.where({ id: v.user }).select("id", "name", "email", "username", "image", "createdAt", "updatedAt", "isAnonymous").prepared.first());
const visibleMistakes = preparedRead({ user: U }, (v) => m.Mistake.where(visible).where({ status: "open", userId: v.user }).orderBy([(x) => x.createdAt.asc(), (x) => x.id.asc()]).select("id", "status", "skillId", "snapshot", "createdAt").prepared.all());
export const reads = {
  activeBlock: (i) => activeBlock({ goal: i.goal, plan: i.plan, user: i.user }),
  courseOutline: async (i) => { const c = await courseOutline({ course: i.course }); return { chapters: c.courseChapters, id: c.id, title: c.title }; },
  goalsOfLearner: (i) => goalsOfLearner({ user: i.user }), openGoals: async (i) => (await openGoals({ user: i.user })).n, planByGoal: (i) => planByGoal({ goal: i.goal }), planItems: (i) => planItems({ plan: i.plan }), skillsByIds: (i) => skillsByIds({ skills: i.skills }),
  usageSum: async (i) => { const r = await usageSum({ since: SINCE, user: i.user }); return { micros: Number(r.micros ?? 0), n: r.n }; }, userById: (i) => userById({ user: i.user }), visibleMistakes: (i) => visibleMistakes({ user: i.user }),
};
