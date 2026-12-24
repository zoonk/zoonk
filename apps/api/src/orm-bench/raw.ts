// @ts-nocheck
import { types } from "pg";
import { newPool } from "./pool";
const toDate = (v) => new Date(`${v.replace(" ", "T")}Z`);
const parsers = { getTypeParser: (oid, format) => (oid === 1114 ? toDate : types.getTypeParser(oid, format)) };
const pool = newPool(); const q = async (text, values) => (await pool.query({ name: `raw_${text.length}`, text, types: parsers, values })).rows;
const VISIBLE = `(m.attempt_id is null or exists (select 1 from attempts a where a.id=m.attempt_id and a.mock_exam_id is null) or exists (select 1 from attempts a join mock_exams e on e.id=a.mock_exam_id where a.id=m.attempt_id and e.status='finished'))`;
export const reads = {
  activeBlock: async (i) => (await q(`select b.id, b.kind, b.status, b.position, b.payload from study_session_blocks b where b.kind='checkpoint' and b.status = any('{active,completed}') and b.payload #>> '{planItemId}' = $3 and exists (select 1 from study_sessions s where s.id=b.session_id and s.user_id=$1 and s.goal_id=$2) order by b.created_at desc, b.id desc limit 1`, [i.user, i.goal, i.plan]))[0] ?? null,
  courseOutline: async (i) => (await q(`select c.id, c.title, (select coalesce(json_agg(json_build_object('position', cc.position, 'chapter', json_build_object('id', ch.id, 'title', ch.title, 'lessons', (select coalesce(json_agg(json_build_object('position', cl.position, 'lesson', json_build_object('id', l.id, 'title', l.title, 'description', l.description)) order by cl.position), '[]') from chapter_lessons cl join library_lessons l on l.id=cl.lesson_id where cl.chapter_id=ch.id))) order by cc.position), '[]') from course_chapters cc join library_chapters ch on ch.id=cc.chapter_id where cc.course_id=c.id) as chapters from courses c where c.id=$1`, [i.course]))[0],
  goalsOfLearner: (i) => q(`select id, title, kind, status, created_at as "createdAt" from goals where user_id=$1 order by created_at desc, id desc`, [i.user]),
  openGoals: async (i) => (await q(`select count(*)::int as n from goals where user_id=$1 and status='active' and kind <> 'placement'`.replace(" and kind <> 'placement'", ""), [i.user]))[0].n,
  planByGoal: async (i) => (await q(`select id, graph, settings from plans where goal_id=$1 limit 1`, [i.goal]))[0],
  planItems: async (i) => (await q(`select p.id, (select coalesce(json_agg(json_build_object('id', t.id, 'kind', t.kind, 'status', t.status, 'position', t.position, 'lesson', (select json_build_object('id', l.id, 'title', l.title) from library_lessons l where l.id=t.lesson_id), 'skill', (select json_build_object('id', s.id, 'name', s.name) from skills s where s.id=t.skill_id)) order by t.position), '[]') from plan_items t where t.plan_id=p.id) as items from plans p where p.id=$1`, [i.plan]))[0],
  skillsByIds: (i) => q(`select id, name, description, language from skills where id = any($1) order by id`, [i.skills]),
  usageSum: async (i) => { const [r] = await q(`select count(*)::int as n, coalesce(sum(cost_micros),0)::text as micros from usage_records where user_id=$1 and sponsor_organization_id is null and created_at > $2`, [i.user, new Date("2020-01-01")]); return { micros: Number(r.micros), n: r.n }; },
  userById: async (i) => (await q(`select id, name, email, username, image, created_at as "createdAt", updated_at as "updatedAt", is_anonymous as "isAnonymous" from users where id=$1 limit 1`, [i.user]))[0],
  visibleMistakes: (i) => q(`select m.id, m.status, m.skill_id as "skillId", m.snapshot, m.created_at as "createdAt" from mistakes m where m.user_id=$1 and m.status='open' and ${VISIBLE} order by m.created_at, m.id`, [i.user]),
};
