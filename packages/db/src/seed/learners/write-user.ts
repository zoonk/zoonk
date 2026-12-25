import { type TransactionClient, eq, foundRow, tables } from "../../index";
import { daysFrom } from "../_utils/dates";
import { seedId } from "../_utils/seed-id";
import { seedAccounts } from "../accounts";
import { type SeedLearner } from "./types";

const SUBSCRIPTION_DAYS = 365;

async function writeAccount(db: TransactionClient, learner: SeedLearner): Promise<string> {
  const data = {
    email: learner.email,
    emailVerified: !learner.isAnonymous,
    isAnonymous: learner.isAnonymous ?? false,
    name: learner.name,
    role: "member",
    username: learner.username,
  };

  const user = foundRow(
    await db
      .insert(tables.users)
      .values(data)
      .onConflictDoUpdate({ set: data, target: tables.users.email })
      .returning(),
  );

  if (!learner.isAnonymous) {
    await seedAccounts(db, { [learner.key]: user });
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
  db,
  userId,
}: {
  learner: SeedLearner;
  now: Date;
  db: TransactionClient;
  userId: string;
}) {
  const id = seedId(`learner:${learner.key}:subscription`);

  if (!learner.plus) {
    await db.delete(tables.subscriptions).where(eq(tables.subscriptions.id, id));
    return;
  }

  const data = getSeedPlus({ now, userId });

  await db
    .insert(tables.subscriptions)
    .values({ id, ...data })
    .onConflictDoUpdate({ set: data, target: tables.subscriptions.id });
}

export async function writeLearnerUser({
  learner,
  now,
  db,
}: {
  learner: SeedLearner;
  now: Date;
  db: TransactionClient;
}): Promise<string> {
  const userId = await writeAccount(db, learner);

  const profile = {
    buddyGlasses: learner.buddy?.glasses ?? "round",
    buddyKind: learner.buddy?.kind ?? null,
    buddyName: learner.buddy?.name ?? null,
    memoryEnabled: true,
  };

  await Promise.all([
    db
      .insert(tables.userLearningProfiles)
      .values({ ...profile, userId })
      .onConflictDoUpdate({ set: profile, target: tables.userLearningProfiles.userId }),
    writePlus({ db, learner, now, userId }),
  ]);

  return userId;
}
