import "server-only";
import { isDeepStrictEqual } from "node:util";
import { tagLesson } from "@zoonk/ai/tasks/lesson-marks/lesson-marks";
import { db, eq, foundRow, sql, tables } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { type ClipCandidate, type ClipDestination } from "../audio/voice-clip";
import { deleteStoredFile } from "../files/delete-stored-file";
import { drawIcon } from "../library/icons/lesson-icon-library";
import { type LessonIconRequest, describeIdeaUse } from "../library/marks/tag-lesson-marks";
import { type PrivateTo } from "../library/private-to";
import { type MarksNeed } from "./_utils/screen-marks";
import { findFixReaders } from "./_utils/team-only-batches";
import {
  type ContentFixMediaNeed,
  type ProducedContentFixMedia,
  readContentFixMedia,
  withoutMarks,
} from "./media-schema";

export {
  checkFixPicture,
  drawFixPicture,
  planFixPicture,
  storeFixPicture,
} from "./_utils/prepare-fix-picture";

export async function listPendingFixMedia(fixId: string): Promise<ContentFixMediaNeed[]> {
  const fix = await db.query.contentFixes.findFirst({
    columns: { media: true },
    where: { id: fixId, mediaOwedAt: { isNotNull: true }, status: "proposed" },
  });

  if (!fix) {
    return [];
  }

  return readContentFixMedia(fix.media).flatMap(({ need, result }) =>
    result === null ? [need] : [],
  );
}

/** Whether the change has it. One withdrawn meanwhile takes nothing. */
export async function recordFixMedia({
  fixId,
  key,
  problems,
  result,
}: {
  fixId: string;
  key: string;
  problems?: string[];
  result: ProducedContentFixMedia | "failed";
}): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [fix] = (
      await tx.execute<{ isOwed: boolean; media: unknown }>(sql`
      SELECT media, voice_owed_at IS NOT NULL AS "isOwed" FROM content_fixes
        WHERE id = ${fixId}::uuid AND status = 'proposed' FOR UPDATE`)
    ).rows;

    if (!fix) {
      return false;
    }

    const media = readContentFixMedia(fix.media);
    const item = media.find(({ need }) => need.key === key);

    // Saved again after its answer was lost, it's there already.
    if (!fix.isOwed || !item || item.result !== null) {
      return result !== "failed" && isDeepStrictEqual(item?.result, result);
    }

    if (result !== "failed" && (result.key !== key || result.kind !== item.need.kind)) {
      throw new Error(`Result does not match media ${key} on content fix ${fixId}`);
    }

    const updated = media.map((entry) =>
      entry === item ? { ...entry, result, ...(problems && { problems }) } : entry,
    );

    foundRow(
      await tx
        .update(tables.contentFixes)
        .set({
          media: updated,
          ...(updated.every((entry) => entry.result && entry.result !== "failed")
            ? { mediaOwedAt: null }
            : {}),
        })
        .where(eq(tables.contentFixes.id, fixId))
        .returning({ id: tables.contentFixes.id }),
    );

    return true;
  });
}

type ClipNeed = Extract<ContentFixMediaNeed, { kind: "clip" }>;

/** Where a fix's clip goes when its need names no organization. */
const DEFAULT_ORG_FOLDER = "default";

/** Internal workflow bridge: how to voice a clip the fix still needs, or null once it doesn't. */
export async function prepareFixClip({
  fixId,
  need,
}: {
  fixId: string;
  need: ClipNeed;
}): Promise<{
  destination: ClipDestination;
  language: string;
  text: string;
  reading?: ClipNeed["reading"];
  usage?: "alphabetSymbol";
} | null> {
  const pending = await listPendingFixMedia(fixId);

  if (!pending.some(({ key }) => key === need.key)) {
    return null;
  }

  const alphabet = need.model === "AlphabetCard";

  return {
    destination: {
      kind: "library",
      orgSlug: need.orgSlug ?? (alphabet ? AI_ORG_SLUG : DEFAULT_ORG_FOLDER),
    },
    language: need.language,
    ...(need.reading ? { reading: need.reading } : {}),
    text: need.text,
    ...(alphabet ? { usage: "alphabetSymbol" as const } : {}),
  };
}

async function findSavedFixClipUrl({ fixId, key }: { fixId: string; key: string }) {
  const fix = await db.query.contentFixes.findFirst({
    columns: { media: true },
    where: { id: fixId },
  });

  const item = fix ? readContentFixMedia(fix.media).find(({ need }) => need.key === key) : null;

  return item?.result && item.result !== "failed" && item.result.kind === "clip"
    ? item.result.url
    : null;
}

/**
 * Internal workflow bridge: saves a voiced clip on the fix. A clip the fix no longer takes is
 * deleted; a replay of a save that already went through finds its own clip and keeps it. Whether it's kept.
 */
export async function saveFixClip({
  candidate,
  fixId,
  need,
}: {
  candidate: ClipCandidate;
  fixId: string;
  need: ClipNeed;
}): Promise<boolean> {
  const { generatedAt, model, promptVersion, runId } = candidate.provenance;

  await recordFixMedia({
    fixId,
    key: need.key,
    result: {
      key: need.key,
      kind: "clip",
      provenance: { generatedAt, model, promptVersion, runId },
      url: candidate.url,
    },
  });

  if ((await findSavedFixClipUrl({ fixId, key: need.key })) === candidate.url) {
    return true;
  }

  await deleteStoredFile({ url: candidate.url });
  return false;
}

/**
 * Internal workflow bridge: what a fix's new idea asks the icon library for, named beside the map's
 * other ideas as a new lesson's are, and who may open the lesson. Null when nothing fits the idea.
 */
export async function nameFixIdeaIcon({
  fixId,
  need: { ideas, index, language, lessonTitle },
}: {
  fixId: string;
  need: Extract<ContentFixMediaNeed, { kind: "ideaIcon" }>;
}): Promise<{ readers: PrivateTo; request: LessonIconRequest | null }> {
  const [{ data }, readers] = await Promise.all([
    tagLesson({ ideas, language, lessonTitle, screens: [] }),
    findFixReaders(fixId),
  ]);

  const [icon, idea] = [data.ideas[index]?.icon, ideas[index]];

  return {
    readers,
    request: icon && idea ? { forIdea: true, need: icon, usedFor: describeIdeaUse(idea) } : null,
  };
}

/**
 * Internal workflow bridge: an icon another idea of the map has would leave that idea without one, so
 * the new idea goes without. Throws while another lesson still draws the icon, so its step retries.
 */
export async function saveFixIdeaIcon({
  fixId,
  iconId,
  need: { ideas, key },
}: {
  fixId: string;
  iconId: string | null;
  need: Extract<ContentFixMediaNeed, { kind: "ideaIcon" }>;
}): Promise<boolean> {
  const isTaken = ideas.some((idea) => idea.iconId === iconId);

  const icon =
    iconId && !isTaken
      ? await db.query.lessonIcons.findFirst({
          columns: { status: true, url: true },
          where: { id: iconId },
        })
      : null;

  if (icon?.status === "running") {
    throw new Error(`The idea icon ${String(iconId)} is still being drawn.`);
  }

  return recordFixMedia({
    fixId,
    key,
    result: icon?.url
      ? { iconId, key, kind: "ideaIcon", url: icon.url }
      : { iconId: null, key, kind: "ideaIcon", url: null },
  });
}

/**
 * Internal workflow bridge: a library icon drawn again, for the approver to see. Null when the image
 * models refuse the subject.
 */
export async function drawFixIcon({
  key,
  need,
}: Extract<ContentFixMediaNeed, { kind: "icon" }>): Promise<ProducedContentFixMedia | null> {
  const drawn = await drawIcon({ need });

  if (!drawn) {
    return null;
  }

  const { generatedAt, ...drawing } = drawn;
  return { ...drawing, generatedAt: generatedAt.toISOString(), key, kind: "icon" };
}

/** Marks only the screens the fix rewrote, one result per screen in the need's order. */
export async function produceFixMarks(need: MarksNeed): Promise<ProducedContentFixMedia> {
  const { data } = await tagLesson({
    ideas: [],
    language: need.language,
    lessonTitle: need.lessonTitle,
    screens: need.screens,
  });

  return {
    key: need.key,
    kind: "marks",
    screens: need.screens.map((_screen, index) => ({
      example: data.screens[index]?.example ?? null,
      underline: data.screens[index]?.underline ?? null,
    })),
  };
}

export async function failFixMedia({
  fixId,
  need,
  problems,
}: {
  fixId: string;
  need: ContentFixMediaNeed;
  problems?: string[];
}): Promise<void> {
  await recordFixMedia({
    fixId,
    key: need.key,
    problems,
    result: need.kind === "marks" ? withoutMarks(need) : "failed",
  });
}
