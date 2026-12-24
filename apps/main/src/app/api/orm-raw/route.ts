// @ts-nocheck
import { prisma as db } from "@zoonk/db";
import { isAllowed } from "../../../orm-bench/page";
/** Ids for the reads: the plan with the most items, whoever's it is. Nothing else leaves the server. */
async function inputs() {
  const [g] = await db.$queryRaw`select g.id::text as goal, p.id::text as plan, g.user_id::text as user from goals g join plans p on p.goal_id = g.id join plan_items i on i.plan_id = p.id group by 1, 2, 3 order by count(*) desc, 1 limit 1`;
  const [c] = await db.$queryRaw`select course_id::text as course from course_chapters group by 1 order by count(*) desc, 1 limit 1`;
  const skills = await db.$queryRaw`select id::text as id from skills order by 1 limit 40`;
  return Response.json({ ...g, ...c, skills: skills.map((r) => r.id) });
}
export const GET = () => (isAllowed() ? inputs() : new Response(null, { status: 404 }));
