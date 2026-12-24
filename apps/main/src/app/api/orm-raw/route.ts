// @ts-nocheck
import { isAllowed, timed } from "../../../orm-bench/page";
import { newPool } from "../../../orm-bench/pool";
/** Ids for the reads: the plan with the most items, whoever's it is. Nothing else leaves the server. */
async function inputs() {
  const one = async (text) => (await newPool().query(text)).rows;
  const [g] = await one("select g.id as goal, p.id as plan, g.user_id as user from goals g join plans p on p.goal_id = g.id join plan_items i on i.plan_id = p.id group by 1, 2, 3 order by count(*) desc, 1 limit 1");
  const [c] = await one("select course_id as course from course_chapters group by 1 order by count(*) desc, 1 limit 1");
  return Response.json({ ...g, ...c, skills: (await one("select id from skills order by 1 limit 40")).map((r) => r.id) });
}
export const GET = (request) => new URL(request.url).searchParams.has("inputs") && isAllowed() ? inputs() : timed(async () => (await import("../../../orm-bench/raw")).reads, request);
