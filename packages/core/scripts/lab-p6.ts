import { prisma } from "@zoonk/db";
import { z } from "zod";
import { defineSchoolList, defineSchoolRead } from "../src/schools/access/define-school-capability";
import { openSchools } from "../src/schools/access/in-schools";
import { runRead } from "../src/schools/access/run-read";
import { readSchoolsAndTheirs } from "../src/schools/access/school-facts";

const any = z.any();
const id = (kind: number, n: number) => `${kind.toString(16).padStart(8, "0")}-0000-7000-8000-${n.toString(16).padStart(12, "0")}`;
const DAY = new Date("2026-11-20");

const classPage = defineSchoolRead({
  area: "learning", input: z.strictObject({ classId: z.string() }), name: "classPage", output: any,
  target: ({ classId }) => ({ class: classId }),
  run: async ({ db }, { classId }) => {
    const students = await db.enrollment.findMany({ where: { classId, endsOn: null }, include: { person: true }, orderBy: { number: "asc" } });
    const personIds = students.map((s) => s.personId);
    const skills = Array.from({ length: 12 }, (_, m) => id(21, m));
    const mastery = await db.mastery.findMany({ where: { personId: { in: personIds }, skillId: { in: skills } } });
    const alerts = await db.personNote.findMany({ where: { isAlert: true, personId: { in: personIds } } });
    const wrong = await db.$queryRaw`SELECT skill_id, person_id, count(*)::int FROM work_answers WHERE person_id = ANY(${personIds}::uuid[]) AND skill_id = ANY(${skills}::uuid[]) AND verdict = 'wrong' AND answered_at > '2026-10-01' GROUP BY 1, 2`;
    const away = await db.attendanceMark.groupBy({ by: ["enrollmentId", "meaning"], where: { enrollmentId: { in: students.map((s) => s.id) } }, _count: true });
    return { students, mastery, alerts, wrong, away };
  },
});
const schoolPage = defineSchoolRead({
  area: "results", input: z.strictObject({ schoolId: z.string() }), name: "schoolPage", output: any,
  target: ({ schoolId }) => ({ school: schoolId }),
  run: async ({ db }) => {
    const results = await db.$queryRaw`SELECT e.grade_key, s.subject_key, r.term_key, count(*)::int, avg((r.calculated->>'value')::float) FROM term_results r JOIN enrollments e ON e.id = r.enrollment_id JOIN class_subjects s ON s.id = r.class_subject_id GROUP BY 1, 2, 3`;
    const skills = await db.$queryRaw`SELECT e.grade_key, m.skill_id, count(*) FILTER (WHERE m.state = 'learning')::int AS low, count(*)::int FROM masteries m JOIN enrollments e ON e.person_id = m.person_id GROUP BY 1, 2`;
    const today = await db.$queryRaw`SELECT count(*)::int AS rolls, sum(cardinality(expected))::int AS due FROM attendance_rolls WHERE day = ${DAY}`;
    return { results, skills, today };
  },
});
const townPage = defineSchoolList({
  area: "results", input: z.strictObject({}), name: "townPage", output: any, from: () => "everySchool",
  run: async ({ reach }) => ({
    rolls: await reach.attendanceRoll.groupBy({ by: ["schoolId"], where: { day: DAY }, _count: true } as never),
    away: await reach.attendanceMark.groupBy({ by: ["schoolId", "meaning"], where: { roll: { day: DAY } }, _count: true } as never),
  }),
});
const today = defineSchoolList({
  area: "attendance", input: z.strictObject({}), name: "today", output: any, from: () => "everySchool",
  run: async ({ reach }) => {
    const subjects = await reach.classSubject.findMany({ include: { schoolClass: { include: { _count: { select: { enrollments: true } } } } } });
    const rolls = await reach.attendanceRoll.findMany({ select: { classId: true, id: true }, where: { day: DAY } });
    const sessions = await reach.classSession.findMany({ where: { day: DAY } });
    return { subjects, rolls, sessions };
  },
});

const at = (values: number[], share: number) => values.toSorted((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * share))]!;
const show = (name: string, ms: number[]) => console.log(`${name.padEnd(44)} median ${at(ms, 0.5).toFixed(1)}  p95 ${at(ms, 0.95).toFixed(1)}  max ${Math.max(...ms).toFixed(1)}  n=${ms.length}`);
async function time(run: () => Promise<unknown>) { const s = performance.now(); await run(); return performance.now() - s; }
async function repeat(n: number, run: (i: number) => Promise<unknown>) { const out: number[] = []; for (let i = 0; i < n; i++) out.push(await time(() => run(i))); return out; }

const placesOf = (...staff: number[]) => staff.map((t) => ({ personId: id(7, t), schoolId: id(1, Math.floor(t / 21) + 1) }));
const readerOf = async (...staff: number[]) => {
  const places = placesOf(...staff);
  return { caller: { kind: "adult" as const, places, sessionId: id(99, 1), userId: id(99, 1) }, schools: await readSchoolsAndTheirs(places.map((p) => p.schoolId)) };
};
const ask = async (capability: any, reader: any, sent: unknown) => {
  const answer = await runRead({ capability, reader, sent });
  if (answer.status !== "ready") throw new Error(`${capability.name}: ${JSON.stringify(answer)}`);
  return answer.data as any;
};

async function main() {
  const [who] = await prisma.$queryRaw<object[]>`SELECT current_user, current_database()`;
  console.log(JSON.stringify(who));
  const principal = await readerOf(0), teacher3 = await readerOf(1, 22, 43);
  const first = await ask(classPage, principal, { classId: id(3, 0) });
  console.log("class page rows", first.students.length, first.mastery.length, first.wrong.length, first.away.length);
  show("class page, 40 students x 12 skills", await repeat(30, () => ask(classPage, principal, { classId: id(3, 0) })));
  show("class page, a teacher of three schools", await repeat(30, () => ask(classPage, teacher3, { classId: id(3, 0) })));
  show("school page, 400 students", await repeat(20, () => ask(schoolPage, principal, { schoolId: id(1, 1) })));
  await prisma.$executeRaw`SELECT 1`;
  show("Today, three schools, alone", await repeat(20, () => ask(today, teacher3, {})));
  const t = await ask(today, teacher3, {});
  const classIds: string[] = [...new Set<string>(t.subjects.map((s: any) => s.classId))];
  console.log("classes on Today", classIds.length);
  const waves: number[] = [], pages: number[] = [];
  for (let w = 0; w < 3; w++) waves.push(...(await Promise.all(Array.from({ length: 30 }, () => time(async () => {
    pages.push(await time(() => ask(today, teacher3, {})));
  })))));
  show("Today, 30 people at once", waves);
  const all = await Promise.all(Array.from({ length: 30 }, async () => {
    const s = performance.now(); await ask(today, teacher3, {}); const page = performance.now() - s;
    await Promise.all(classIds.map((classId) => ask(classPage, teacher3, { classId })));
    return { page, all: performance.now() - s };
  }));
  show(`Today + ${classIds.length} pages ahead, 30 at once: Today`, all.map((a) => a.page));
  show(`Today + ${classIds.length} pages ahead, 30 at once: all`, all.map((a) => a.all));
  const read = [id(1, 1)];
  const plain = () => prisma.$queryRaw`SELECT 1`;
  const wrapped = () => openSchools({ read, writes: false }, ({ db }) => db.$queryRaw`SELECT 1`);
  await Promise.all(Array.from({ length: 10 }, plain));
  show("one query, plain, ten side by side", await repeat(100, () => Promise.all(Array.from({ length: 10 }, plain))));
  show("one query, wrapped, ten side by side", await repeat(100, () => Promise.all(Array.from({ length: 10 }, wrapped))));
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
