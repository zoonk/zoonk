import "server-only";
import { type BuddyGlasses, and, prisma } from "@zoonk/db";
import { isCountryCode } from "@zoonk/utils/countries";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getLearningProfileCacheTag } from "../cache/tags";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { listAvailableGlasses } from "../milestones/_utils/owned-glasses";
import { getLearnerSession } from "../users/get-session";
import { findLearningProfileView } from "./_utils/learning-profile-view";
import { DEFAULT_BUDDY } from "./default-buddy";
import {
  type LearningProfileUpdateInput,
  type LearningProfileView,
} from "./learning-profile-contract";

export type LearningProfileUpdateResult =
  | { profile: LearningProfileView; status: "updated" }
  | { status: "glassesNotEarned" | "goalNotFound" | "invalidCountry" | "unauthorized" };

function getBuddyData(buddy: LearningProfileUpdateInput["buddy"]) {
  if (buddy === undefined) {
    return {};
  }

  if (buddy === null) {
    return { buddyGlasses: DEFAULT_BUDDY.glasses, buddyKind: null, buddyName: null };
  }

  return {
    buddyGlasses: buddy.glasses ?? DEFAULT_BUDDY.glasses,
    buddyKind: buddy.kind,
    buddyName: buddy.name ?? null,
  };
}

function getProfileData(input: LearningProfileUpdateInput) {
  return {
    ...(input.homeCountry !== undefined && { homeCountry: input.homeCountry }),
    ...(input.activeGoalId !== undefined && { activeGoalId: input.activeGoalId }),
    ...(input.soundsEnabled !== undefined && { soundsEnabled: input.soundsEnabled }),
    ...(input.leftHanded !== undefined && { leftHanded: input.leftHanded }),
    ...(input.shareUsageData !== undefined && { shareUsageData: input.shareUsageData }),
    ...getBuddyData(input.buddy),
    ...(input.buddyGlasses !== undefined && { buddyGlasses: input.buddyGlasses }),
  };
}

type ProfileData = ReturnType<typeof getProfileData>;

/** Showing unsaved defaults must not create rows or change plan inputs. */
const UNSAVED_PROFILE = {
  activeGoalId: null,
  buddyGlasses: DEFAULT_BUDDY.glasses,
  buddyKind: null,
  buddyName: null,
  homeCountry: null,
  leftHanded: false,
  shareUsageData: null,
  soundsEnabled: true,
} satisfies { [Field in keyof ProfileData]-?: ProfileData[Field] | null };

async function writeProfile({ data, userId }: { data: ProfileData; userId: string }) {
  return writeLearnerChange({ userId }, async (tx) => {
    const current =
      (await tx.orm.public.UserLearningProfile.where({ userId }).first()) ?? UNSAVED_PROFILE;

    const changed = Object.entries(data).some(([key, value]) =>
      Object.entries(current).some(([field, saved]) => field === key && value !== saved),
    );

    if (!changed) {
      return unchanged(false);
    }

    await tx.orm.public.UserLearningProfile.upsert({
      conflictOn: ["userId"],
      create: { ...data, userId },
      update: data,
    });

    return true;
  });
}

async function hasEarnedGlasses({ glasses, userId }: { glasses: BuddyGlasses; userId: string }) {
  const available = await listAvailableGlasses(userId);
  return available.includes(glasses);
}

async function isSelectableGoal({ goalId, userId }: { goalId: string; userId: string }) {
  const goal = await prisma.orm.public.Goal.where((row) =>
    and(row.id.eq(goalId), row.status.neq("archived"), row.userId.eq(userId)),
  )
    .select("id")
    .first();

  return goal !== null;
}

async function findInvalidField({
  input,
  userId,
}: {
  input: LearningProfileUpdateInput;
  userId: string;
}): Promise<"glassesNotEarned" | "goalNotFound" | null> {
  const glasses = input.buddyGlasses ?? input.buddy?.glasses;
  const goalId = input.activeGoalId;

  const [glassesAllowed, goalAllowed] = await Promise.all([
    glasses ? hasEarnedGlasses({ glasses, userId }) : true,
    goalId ? isSelectableGoal({ goalId, userId }) : true,
  ]);

  if (!glassesAllowed) {
    return "glassesNotEarned";
  }

  return goalAllowed ? null : "goalNotFound";
}

/** What someone sets from a company's site: their plan there, and choices of theirs that hold on every site. */
const SITE_FIELDS = new Set<string>([
  "activeGoalId",
  "shareUsageData",
  "soundsEnabled",
] satisfies (keyof LearningProfileUpdateInput)[]);

async function selectSiteGoal({
  goalId,
  organizationId,
  userId,
}: {
  goalId: string | null;
  organizationId: string;
  userId: string;
}): Promise<boolean> {
  return writeLearnerChange({ userId }, async (tx) => {
    if (
      goalId &&
      !(await tx.orm.public.Goal.where((row) =>
        and(
          row.id.eq(goalId),
          row.organizationId.eq(organizationId),
          row.status.neq("archived"),
          row.userId.eq(userId),
        ),
      )
        .select("id")
        .first())
    ) {
      return unchanged(false);
    }

    const organizationUser = { organizationId, userId };

    await tx.orm.public.BrandPerson.upsert({
      conflictOn: ["organizationId", "userId"],
      create: { ...organizationUser, currentGoalId: goalId },
      update: { currentGoalId: goalId },
    });

    return true;
  });
}

async function updateOnSite({
  input,
  language,
  organizationId,
  userId,
}: {
  input: LearningProfileUpdateInput;
  language: string;
  organizationId: string;
  userId: string;
}): Promise<LearningProfileUpdateResult> {
  if (Object.keys(input).some((field) => !SITE_FIELDS.has(field))) {
    return { status: "unauthorized" };
  }

  const { activeGoalId: goalId, ...choices } = input;

  if (goalId !== undefined && !(await selectSiteGoal({ goalId, organizationId, userId }))) {
    return { status: "goalNotFound" };
  }

  await writeProfile({ data: getProfileData(choices), userId });
  revalidateCacheTags([getLearningProfileCacheTag(userId)]);

  const person = await prisma.orm.public.BrandPerson.where({ organizationId, userId })
    .select("currentGoalId")
    .first();

  const profile = await findLearningProfileView({
    language,
    site: { activeGoalId: person?.currentGoalId ?? null, organizationId },
    userId,
  });

  return { profile, status: "updated" };
}

export async function updateLearningProfile(
  input: LearningProfileUpdateInput,
  language = "en",
): Promise<LearningProfileUpdateResult> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (
    input.homeCountry !== undefined &&
    input.homeCountry !== null &&
    !isCountryCode(input.homeCountry)
  ) {
    return { status: "invalidCountry" };
  }

  const userId = session.user.id;

  if (session.site) {
    return updateOnSite({ input, language, organizationId: session.site.organizationId, userId });
  }

  const invalidField = await findInvalidField({ input, userId });

  if (invalidField) {
    return { status: invalidField };
  }

  const data = getProfileData(input);

  const changed = await writeProfile({ data, userId });

  if (changed) {
    revalidateCacheTags([getLearningProfileCacheTag(userId)]);
  }

  return { profile: await findLearningProfileView({ language, userId }), status: "updated" };
}
