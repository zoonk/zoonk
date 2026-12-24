import { type TransactionClient } from "../../../index";
import { daysFrom } from "../_utils/dates";
import { seedId } from "../_utils/seed-id";
import { seedAccounts } from "../accounts";
import { type SeedLearner } from "./types";

const SUBSCRIPTION_DAYS = 365;

async function writeAccount(prisma: TransactionClient, learner: SeedLearner): Promise<string> {
  const data = {
    email: learner.email,
    emailVerified: !learner.isAnonymous,
    isAnonymous: learner.isAnonymous ?? false,
    name: learner.name,
    role: "member",
    username: learner.username,
  };

  const user = await prisma.orm.public.User.upsert({
    conflictOn: ["email"],
    create: data,
    update: data,
  });

  if (!learner.isAnonymous) {
    await seedAccounts(prisma, { [learner.key]: user });
  }

  return user.id;
}

export function getSeedPlus({ now, userId }: { now: Date; userId: string }) {
  return {
    periodEnd: daysFrom(now, SUBSCRIPTION_DAYS),
    periodStart: now,
    plan: "plus",
    provider: "zoonk" as const,
    referenceId: userId,
    status: "active",
  };
}

async function writePlus({
  learner,
  now,
  prisma,
  userId,
}: {
  learner: SeedLearner;
  now: Date;
  prisma: TransactionClient;
  userId: string;
}) {
  const id = seedId(`learner:${learner.key}:subscription`);

  if (!learner.plus) {
    await prisma.orm.public.Subscription.where({ id }).deleteAndCount();
    return;
  }

  const data = getSeedPlus({ now, userId });
  await prisma.orm.public.Subscription.upsert({ create: { id, ...data }, update: data });
}

export async function writeLearnerUser({
  learner,
  now,
  prisma,
}: {
  learner: SeedLearner;
  now: Date;
  prisma: TransactionClient;
}): Promise<string> {
  const userId = await writeAccount(prisma, learner);

  const profile = {
    buddyGlasses: learner.buddy?.glasses ?? "round",
    buddyKind: learner.buddy?.kind ?? null,
    buddyName: learner.buddy?.name ?? null,
    memoryEnabled: true,
  };

  await Promise.all([
    prisma.orm.public.UserLearningProfile.upsert({
      conflictOn: ["userId"],
      create: { ...profile, userId },
      update: profile,
    }),
    writePlus({ learner, now, prisma, userId }),
  ]);

  return userId;
}
