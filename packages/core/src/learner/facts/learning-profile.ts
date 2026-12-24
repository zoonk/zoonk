import "server-only";
import { isGivenId, param, preparedRead, prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearningProfileCacheTag } from "../../cache/tags";
import { currentGoal, isListedGoal } from "../../goals/_utils/current-goal";
import { getLearnerSession } from "../../users/get-session";
import { type GoalSession, readOwnedGoal } from "./owned-goal";

const readProfileRow = preparedRead({ userId: param.uuid }, (values) =>
  prisma.orm.public.UserLearningProfile.where({ userId: values.userId }).prepared.first(),
);

/** Internal GET fact; the public capability derives the actor, including for a guest. */
export async function readLearningProfile(userId: string) {
  "use cache: private";

  cacheTag(getLearningProfileCacheTag(userId));

  const [session, profile] = await Promise.all([getLearnerSession(), readProfileRow({ userId })]);

  // Where they live is for zoonk.com: a company's site never answers it.
  return profile && session?.site ? { ...profile, homeCountry: null } : profile;
}

export async function readSelection(session: GoalSession) {
  "use cache: private";
  const userId = session.user.id;
  cacheTag(getLearningProfileCacheTag(userId));

  if (!session.site) {
    const profile = await readLearningProfile(userId);
    return profile?.activeGoalId ?? null;
  }

  const person = await prisma.orm.public.BrandPerson.where({
    organizationId: session.site.organizationId,
    userId,
  })
    .select("currentGoalId")
    .first();

  return person?.currentGoalId ?? null;
}

const readGoalRows = preparedRead(
  { organizationId: param.uuidOrNull, userId: param.uuid },
  (values) =>
    prisma.orm.public.Goal.where({ userId: values.userId })
      .where((goal, tools) => isGivenId(tools, goal.organizationId, values.organizationId))
      .orderBy((row) => row.createdAt.asc())
      .prepared.all(),
);

export async function readLearnerGoals(session: GoalSession) {
  "use cache: private";

  const userId = session.user.id;
  cacheTag(getGoalsCacheTag(userId));

  const organizationId = session.site?.organizationId;

  return readGoalRows({ organizationId: organizationId ?? null, userId });
}

export async function readCurrentGoal(session: GoalSession) {
  "use cache: private";

  const userId = session.user.id;
  cacheTag(getGoalsCacheTag(userId), getLearningProfileCacheTag(userId));

  const activeGoalId = await readSelection(session);

  if (activeGoalId) {
    const selected = await readOwnedGoal(session, activeGoalId);

    if (!selected) {
      return { status: "notFound" as const };
    }

    if (isListedGoal(selected)) {
      return { goal: selected, status: "ready" as const };
    }
  }

  const goal = currentGoal({ goals: await readLearnerGoals(session) });

  return goal ? { goal, status: "ready" as const } : { status: "noGoal" as const };
}

export async function readAdmittedActiveGoal(userId: string) {
  const session = await getLearnerSession();
  return session?.user.id === userId ? readActiveGoal(session) : null;
}

export async function readActiveGoal(session: GoalSession) {
  const current = await readCurrentGoal(session);
  return current.goal ?? null;
}
