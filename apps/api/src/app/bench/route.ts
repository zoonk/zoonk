import { createHmac, randomUUID } from "node:crypto";
import { run } from "./run";

/** Temporary, for timing two previews: which reads each learner makes, with a login for each. Previews only. */
const LEARNERS = 8;

type Ids = Record<string, string[]>;

async function ids(query: string): Promise<string[]> {
  const rows = await run(query);
  return rows.map((row) => String(Object.values(row)[0]));
}

async function idsOf(user: string | null): Promise<Ids> {
  const me = user ? `'${user}'::uuid` : "null::uuid";
  const plans = `plans p join goals g on g.id = p.goal_id where g.user_id = ${me}`;
  const planItems = `plan_items i join plans p on p.id = i.plan_id join goals g on g.id = p.goal_id where g.user_id = ${me}`;

  const queries: Record<string, string> = {
    attemptId: `select id from attempts where user_id = ${me} order by id desc limit 3`,
    blockId: `select b.id from study_session_blocks b join study_sessions s on s.id = b.session_id where s.user_id = ${me} order by b.id desc limit 6`,
    brandId: "select id from organizations where kind = 'brand' order by id limit 4",
    brandSlug: "select slug from organizations where kind = 'brand' order by id limit 4",
    chapterId: `select distinct cc.chapter_id from course_chapters cc join goals g on g.primary_course_id = cc.course_id where g.user_id = ${me} order by 1 limit 6`,
    conversationId: `select id from language_conversations where user_id = ${me} order by id desc limit 3`,
    courseId: `select distinct primary_course_id from goals where user_id = ${me} and primary_course_id is not null order by 1 limit 3`,
    goalId: `select id from goals where user_id = ${me} order by id desc limit 3`,
    itemId: `select distinct item_id from attempts where user_id = ${me} and item_id is not null order by 1 limit 4`,
    lessonId: `select distinct i.lesson_id from ${planItems} and i.lesson_id is not null order by 1 limit 6`,
    mindMapId: "select id from mind_maps order by id limit 3",
    planId: `select p.id from ${plans} order by p.id limit 3`,
    planItemId: `select i.id from ${planItems} order by i.id limit 4`,
    questionId: `select q.id from lesson_questions q join lesson_question_threads t on t.id = q.thread_id where t.user_id = ${me} order by q.id limit 3`,
    sessionId: `select id from study_sessions where user_id = ${me} order by id desc limit 4`,
    skillId: `select skill_id from learner_skills where user_id = ${me} order by skill_id limit 4`,
    slug: "select slug from mind_maps where slug is not null order by id limit 3",
    sourceId: "select id from sources order by id limit 3",
    testOutId: `select id from test_outs where user_id = ${me} order by id limit 3`,
    understandingId: `select id from goal_understandings where user_id = ${me} order by id limit 2`,
  };

  const found = await Promise.all(
    Object.entries(queries).map(async ([name, query]) => [name, await ids(query)] as const),
  );

  return Object.fromEntries(found);
}

async function signIn(user: string): Promise<string> {
  const token = randomUUID().replaceAll("-", "");

  await run(
    `insert into sessions (id, token, user_id, expires_at, created_at, updated_at) values (gen_random_uuid(), '${token}', '${user}'::uuid, now() + interval '1 day', now(), now()) returning id`,
  );

  const signature = createHmac("sha256", process.env.BETTER_AUTH_SECRET ?? "")
    .update(token)
    .digest("base64");

  const value = encodeURIComponent(`${token}.${signature}`);
  return `__Secure-better-auth.session_token=${value}; better-auth.session_token=${value}`;
}

export async function GET(request: Request) {
  if (process.env.VERCEL_ENV !== "preview" || !request.url) {
    return new Response(null, { status: 404 });
  }

  const users = await ids(
    `select g.user_id from goals g join users u on u.id = g.user_id group by g.user_id order by count(*) desc, g.user_id limit ${LEARNERS}`,
  );

  const learners: { cookie: string; ids: Ids }[] = [];

  for (const user of [null, ...users]) {
    // oxlint-disable-next-line no-await-in-loop -- One learner's reads at a time.
    learners.push({ cookie: user ? await signIn(user) : "", ids: await idsOf(user) });
  }

  const open = "c.visibility = 'public' and c.is_published";

  const [chapters, courses, lessons, server] = await Promise.all([
    ids(
      `select distinct cc.chapter_id from course_chapters cc join courses c on c.id = cc.course_id where ${open} order by 1 limit 300`,
    ),
    ids(`select c.id from courses c where ${open} order by 1 limit 100`),
    ids(
      `select distinct cl.lesson_id from chapter_lessons cl join course_chapters cc on cc.chapter_id = cl.chapter_id join courses c on c.id = cc.course_id where ${open} order by 1 limit 200`,
    ),
    run("select version() as v, (select count(*) from goals) as goals"),
  ]);

  return Response.json({ catalog: { chapters, courses, lessons }, learners, server: String(server[0]?.v) });
}
