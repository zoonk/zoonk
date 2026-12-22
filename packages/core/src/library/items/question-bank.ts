import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type Goal, type TransactionClient, prisma } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { loadSkillSurvivorMap } from "../../learner/_utils/update-learner-skill";
import { type PlanGraph, parsePlanGraph } from "../../plans/path/plan-state";
import {
  type ContentOwner,
  LIBRARY_OWNER,
  chaptersOwnedBy,
  itemsOwnedBy,
  lessonsOwnedBy,
} from "../_utils/content-organization";
import { teamRowsVisibleTo } from "../_utils/library-visibility";
import { toIdKey } from "../_utils/shared-rows";

/**
 * Whose questions and lessons a goal uses: those of the course that teaches each skill, never
 * another company's or, for a company's course, the library's.
 */
export type QuestionBank = {
  /** Owners of the skills whose courses aren't all `owner`'s. */
  owners: ReadonlyMap<string, readonly ContentOwner[]>;
  owner: ContentOwner;
  viewerId: string | null;
};

/** Zoonk's own questions, for a read or a goal with no course. */
export const LIBRARY_BANK: QuestionBank = {
  owner: LIBRARY_OWNER,
  owners: new Map(),
  viewerId: null,
};

export function companyBank(owner: ContentOwner, viewerId: string | null = null): QuestionBank {
  return { owner, owners: new Map(), viewerId };
}

function listGraphSkills(graph: PlanGraph) {
  return [...graph.skills, ...(graph.extraSkills ?? []), ...(graph.optionSkills ?? [])];
}

async function readCompanyCourseRows(courseIds: string[], client: TransactionClient = prisma) {
  return courseIds.length > 0
    ? client.course.findMany({
        select: { id: true, organizationId: true, visibility: true },
        where: { id: { in: courseIds }, organization: { slug: { not: AI_ORG_SLUG } } },
      })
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
    : await tx.plan.findUnique({ select: { graph: true }, where: { goalId: goal.id } });

  return readQuestionBank({
    graph: graph ?? parsePlanGraph(plan?.graph),
    primaryCourseId: goal.primaryCourseId,
    tx,
    viewerId: goal.userId,
  });
}

/** Whose a question written for this skill is. */
export function getQuestionOwner(bank: QuestionBank, skillId: string): ContentOwner {
  return bank.owners.get(skillId)?.[0] ?? bank.owner;
}

/** Rows of `skillId`, split by whose they are. */
function bySkillOwner<T extends object>(
  bank: QuestionBank,
  toFilter: (organizationId: string | null) => T,
) {
  const exceptions = [...bank.owners];

  if (exceptions.length === 0) {
    return toFilter(bank.owner.organizationId);
  }

  const groups = Map.groupBy(
    exceptions.flatMap(([skillId, owners]) => owners.map((owner) => ({ owner, skillId }))),
    ({ owner }) => owner.organizationId,
  );

  return {
    OR: [
      {
        AND: [toFilter(bank.owner.organizationId)],
        skillId: { notIn: exceptions.map(([skillId]) => skillId) },
      },
      ...[...groups].map(([organizationId, group]) => ({
        AND: [toFilter(organizationId)],
        skillId: { in: group.map(({ skillId }) => skillId) },
      })),
    ],
  };
}

/** A question only the company's members may be asked, whoever holds it already. */
export function itemsReadableBy(viewerId: string | null) {
  return viewerId
    ? { OR: [{ teamOnly: false }, teamRowsVisibleTo(viewerId)] }
    : { teamOnly: false };
}

export function getBankFilter(bank: QuestionBank) {
  return { AND: [bySkillOwner(bank, itemsOwnedBy), itemsReadableBy(bank.viewerId)] };
}

/** `ChapterSkill` rows whose chapter teaches its skill for the bank's goal. */
export function getBankChapterFilter(bank: QuestionBank) {
  return bySkillOwner(bank, (organizationId) => ({ chapter: chaptersOwnedBy(organizationId) }));
}

/** `LessonSkill` rows whose lesson teaches its skill for the bank's goal. */
export function getBankLessonFilter(bank: QuestionBank) {
  return bySkillOwner(bank, (organizationId) => ({ lesson: lessonsOwnedBy(organizationId) }));
}
