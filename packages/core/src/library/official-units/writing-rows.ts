import "server-only";
import { type ContentWriting, prisma } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { z } from "zod";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import { type WritingKey } from "./claim-writing";

const MOST_TRIES = 3;
/** Longer than any one step, which touches its row when it's over. */
const QUIET_MS = 1_800_000;

/**
 * Every piece of an item for one age and language, with one more try counted on the open ones. Null when
 * nothing is left, or when it failed so many times that a person has to look.
 */
export async function takeWriting({
  itemId,
  language,
  stage,
}: WritingKey): Promise<ContentWriting[] | null> {
  const rows = await prisma.contentWriting.findMany({ where: { itemId, language, stage } });
  const open = rows.filter(({ state }) => state === "writing");
  const [first] = open;

  if (!first) {
    return null;
  }

  const ids = open.map(({ id }) => id);

  if (open.some(({ tries }) => tries >= MOST_TRIES)) {
    await endWriting({ ids, state: "stopped" });

    reportFailure("Official content failed too many times", {
      key: first.piece,
      tags: { "writing.id": first.id },
    });

    return null;
  }

  await prisma.contentWriting.updateMany({
    data: { tries: { increment: 1 } },
    where: { id: { in: ids } },
  });

  return rows;
}

const savedSchema = z.record(z.string(), z.unknown());

/** Where one answer of a run is kept: its rows, under a name no other answer has. */
export type KeptAt = { ids: readonly string[]; name: string };

/** What was kept there. Undefined when nobody has asked for it yet, since an answer may be null. */
export async function readKept({ ids, name }: KeptAt): Promise<unknown> {
  const rows = await prisma.contentWriting.findMany({
    select: { saved: true },
    where: { id: { in: [...ids] } },
  });

  const saved = rows.map((row) => savedSchema.parse(row.saved));
  return saved.find((one) => Object.hasOwn(one, name))?.[name];
}

/** Kept the moment it's paid for. Every piece of the item sees it, one somebody writes later included. */
export async function saveWriting({
  ids,
  part,
}: {
  ids: readonly string[];
  part: Record<string, unknown>;
}): Promise<void> {
  await prisma.$executeRaw`
    UPDATE content_writings SET saved = saved || ${JSON.stringify(part)}::jsonb, updated_at = now()
    WHERE id = ANY(${[...ids]}::uuid[])`;
}

/** What a piece somebody writes later goes on from. The rest was only for a run that dies. */
const KEPT_AFTER = ["placed", "skills", "unit"];

/** Closes a piece. From here on it costs what its calls did, and not what was set aside. */
export async function endWriting({
  ids,
  state,
}: {
  ids: readonly string[];
  state: "stopped" | "written";
}): Promise<void> {
  await prisma.contentWriting.updateMany({
    data: { endedAt: new Date(), state },
    where: { id: { in: [...ids] }, state: "writing" },
  });

  await prisma.$executeRaw`
    UPDATE content_writings SET saved = coalesce(
      (SELECT jsonb_object_agg(key, value) FROM jsonb_each(saved) WHERE key = ANY(${KEPT_AFTER})), '{}')
    WHERE id = ANY(${[...ids]}::uuid[])`;

  revalidateCourseContent([SCHOOL_LIBRARY_CACHE_TAG]);
}

function whereQuiet(now: Date) {
  return { state: "writing" as const, updatedAt: { lt: new Date(now.getTime() - QUIET_MS) } };
}

/** What was claimed and whose run died, or never started. Starting it again goes on from what's saved. */
export async function listQuietRuns(now: Date): Promise<WritingKey[]> {
  return prisma.contentWriting.findMany({
    distinct: ["itemId", "language", "stage"],
    select: { itemId: true, language: true, stage: true },
    where: whereQuiet(now),
  });
}

export async function hasQuietRuns(now: Date): Promise<boolean> {
  return (await prisma.contentWriting.count({ take: 1, where: whereQuiet(now) })) > 0;
}

/** How many items are being written now, whoever asked: for soon, or for a week nobody has reached. */
export async function countRunning({ canWait }: { canWait: boolean }): Promise<number> {
  const running = await prisma.contentWriting.findMany({
    distinct: ["itemId", "language", "stage"],
    select: { id: true },
    where: { canWait, state: "writing" },
  });

  return running.length;
}

/** What somebody has claimed of these items, for one age and language. */
export function listClaimed({
  itemIds,
  language,
  stage,
}: Omit<WritingKey, "itemId"> & { itemIds: readonly string[] }) {
  return prisma.contentWriting.findMany({
    select: { endedAt: true, itemId: true, piece: true, state: true },
    where: { itemId: { in: [...itemIds] }, language, stage },
  });
}
