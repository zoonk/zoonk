import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheLife, cacheTag } from "next/cache";
import { getWarmUpCacheTag } from "../../cache/tags";
import { getSession } from "../../users/get-session";
import { type WarmUpDeck, warmUpDeckSchema } from "./warm-up-contract";

export type WarmUpResult =
  | { deck: WarmUpDeck; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" };

async function readWarmUpCards(warmUpId: string): Promise<WarmUpDeck> {
  "use cache";
  cacheLife("catalog");
  cacheTag(getWarmUpCacheTag(warmUpId));

  const deck = await prisma.warmUp.findUniqueOrThrow({
    select: { cards: true, id: true, language: true },
    where: { id: warmUpId, privateGoalId: null },
  });

  return warmUpDeckSchema.parse(deck);
}

export async function getWarmUp(warmUpId: string): Promise<WarmUpResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (!isUuid(warmUpId)) {
    return { status: "notFound" };
  }

  const id = warmUpId.toLowerCase();

  const ready = await prisma.warmUp.findUnique({
    select: { privateGoalId: true },
    where: { id, status: "ready" },
  });

  if (!ready) {
    return { status: "notFound" };
  }

  if (!ready.privateGoalId) {
    return { deck: await readWarmUpCards(id), status: "ready" };
  }

  const deck = await prisma.warmUp.findUnique({
    select: { cards: true, id: true, language: true },
    where: { id, privateGoal: { userId: session.user.id, warmUpId: id } },
  });

  return deck ? { deck: warmUpDeckSchema.parse(deck), status: "ready" } : { status: "notFound" };
}
