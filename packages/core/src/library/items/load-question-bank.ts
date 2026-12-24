import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type Goal, type TransactionClient, and, prisma } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { loadSkillSurvivorMap } from "../../learner/_utils/update-learner-skill";
import { type PlanGraph, parsePlanGraph } from "../../plans/path/plan-state";
import { type ContentOwner, LIBRARY_OWNER } from "../_utils/content-organization";
import { toIdKey } from "../_utils/shared-rows";
import { LIBRARY_BANK, type QuestionBank } from "./question-bank";

function listGraphSkills(graph: PlanGraph) {
  return [...graph.skills, ...(graph.extraSkills ?? []), ...(graph.optionSkills ?? [])];
}

async function readCompanyCourseRows(courseIds: string[], client: TransactionClient = prisma) {
  return courseIds.length > 0
    ? client.orm.public.Course.where((row) =>
        and(
          row.id.in(courseIds),
          row.organization.some((organization) => organization.slug.neq(AI_ORG_SLUG)),
        ),
      )
        .select("id", "organizationId", "visibility")
        .all()
    : [];
}

async function getCompanyCourseRows(courseIds: string[]) {
  "use cache";
  return readCompanyCourseRows(courseIds);
}

async function loadCompanyCourses(courseIds: string[], client: TransactionClient) {
  const rows =
    client === prisma
      ? await getCompanyCourseRows(courseIds)
      : await readCompanyCourseRows(courseIds, client);

  return new Map(
    rows.map((row): [string, ContentOwner] => [
      row.id,
      { organizationId: row.organizationId, teamOnly: row.visibility === "private" },
    ]),
  );
}

/** One owner per organization. A skill any team-only course teaches keeps its questions to the team. */
function listOwners(owners: readonly ContentOwner[]): ContentOwner[] {
  return [...Map.groupBy(owners, (owner) => owner.organizationId)].map(
    ([organizationId, same]) => ({
      organizationId,
      teamOnly: same.some((owner) => owner.teamOnly),
    }),
  );
}

/** A new question goes to a team before anyone else, then to the plan's main course, whatever the plan's order. */
function byWriteOrder(main: ContentOwner) {
  const isMain = (owner: ContentOwner) => owner.organizationId === main.organizationId;

  return (a: ContentOwner, b: ContentOwner) =>
    Number(b.teamOnly) - Number(a.teamOnly) ||
    Number(isMain(b)) - Number(isMain(a)) ||
    (a.organizationId ?? "").localeCompare(b.organizationId ?? "");
}

/** Internal: the plan must be the viewer's, or shared. */
export async function readQuestionBank({
  graph,
  primaryCourseId,
  tx = prisma,
  viewerId,
}: {
  graph: PlanGraph;
  primaryCourseId: string | null;
  tx?: TransactionClient;
  viewerId: string | null;
}): Promise<QuestionBank> {
  const skills = listGraphSkills(graph);

  const courseIds = toIdKey([primaryCourseId, ...skills.flatMap((skill) => skill.courseIds ?? [])]);

  const companies = await loadCompanyCourses(courseIds, tx);

  if (companies.size === 0) {
    return { ...LIBRARY_BANK, viewerId };
  }

  const ownerOf = (courseId: string) => companies.get(courseId) ?? LIBRARY_OWNER;
  const owner = primaryCourseId ? ownerOf(primaryCourseId) : LIBRARY_OWNER;

  const taught = skills.filter((skill) => skill.courseIds && skill.courseIds.length > 0);

  const survivors = await loadSkillSurvivorMap(
    taught.map((skill) => skill.skillId),
    tx,
  );

  const survivorOf = (skillId: string) => survivors.get(skillId) ?? skillId;

  // Merged skills are one skill, so the owners of both decide who may be asked its questions.
  const merged = Map.groupBy(taught, (skill) => survivorOf(skill.skillId));

  const owners = [...merged].flatMap(([survivorId, same]) => {
    const all = listOwners(
      same.flatMap((skill) => (skill.courseIds ?? []).map((courseId) => ownerOf(courseId))),
    ).toSorted(byWriteOrder(owner));

    const ids = new Set([survivorId, ...same.map((skill) => skill.skillId)]);
    return isDeepStrictEqual(all, [owner]) ? [] : [...ids].map((id) => [id, all] as const);
  });

  return { owner, owners: new Map(owners), viewerId };
}

/** Internal: the goal must be the learner's. `graph` saves a read when the caller has the plan's. */
export async function loadQuestionBank({
  goal,
  graph,
  tx = prisma,
}: {
  goal: Pick<Goal, "id" | "primaryCourseId" | "userId"> | null;
  graph?: PlanGraph;
  tx?: TransactionClient;
}): Promise<QuestionBank> {
  if (!goal) {
    return LIBRARY_BANK;
  }

  const plan = graph
    ? null
    : await tx.orm.public.Plan.where({ goalId: goal.id }).select("graph").first();

  return readQuestionBank({
    graph: graph ?? parsePlanGraph(plan?.graph),
    primaryCourseId: goal.primaryCourseId,
    tx,
    viewerId: goal.userId,
  });
}
