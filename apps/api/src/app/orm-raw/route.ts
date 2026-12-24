// @ts-nocheck
import { isAllowed, timed } from "../../orm-bench/page";
import { newPool } from "../../orm-bench/pool";
/** Ids for the reads: the plan with the most items, whoever's it is. Nothing else leaves the server. */
async function inputs(median) {
  const one = async (text) => (await newPool().query(text)).rows;
  const half = (from) => (median ? ` offset (select count(*) / 2 from (${from}) z)` : "");
  const plans = "select g.id as goal, p.id as plan, g.user_id as user, count(*) as size from goals g join plans p on p.goal_id = g.id join plan_items i on i.plan_id = p.id group by 1, 2, 3"; const courses = "select course_id as course, count(*) as size from course_chapters group by 1";
  const [g] = await one(`${plans} order by count(*) desc, 1${half(plans)} limit 1`);
  const [c] = await one(`${courses} order by count(*) desc, 1${half(courses)} limit 1`);
  return Response.json({ goal: g.goal, plan: g.plan, user: g.user, course: c.course, sizes: { chapters: Number(c.size), items: Number(g.size) }, skills: (await one("select id from skills order by 1 limit 40")).map((r) => r.id) });
}
export const GET = (request) => new URL(request.url).searchParams.has("inputs") && isAllowed() ? inputs(new URL(request.url).searchParams.has("median")) : timed(async () => (await import("../../orm-bench/raw")).reads, request);
