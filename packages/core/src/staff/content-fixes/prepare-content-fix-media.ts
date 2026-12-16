import "server-only";
import { toIconNeed } from "@zoonk/ai/tasks/icons/icon-need";
import { tagLesson } from "@zoonk/ai/tasks/lesson-marks/lesson-marks";
import { prisma, sql } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { type ClipCandidate, type ClipDestination } from "../../audio/voice-clip";
import { deleteStoredFile } from "../../files/delete-stored-file";
import {
  claimLessonIcons,
  drawLessonIcon,
  failLessonIcon,
} from "../../library/icons/lesson-icon-library";
import { type MarksNeed } from "./_utils/screen-marks";
import {
  type ContentFixMediaNeed,
  type ProducedContentFixMedia,
  readContentFixMedia,
} from "./media-schema";

export {
  checkFixPicture,
  drawFixPicture,
  planFixPicture,
  storeFixPicture,
} from "./_utils/prepare-fix-picture";

export async function listPendingFixMedia(fixId: string): Promise<ContentFixMediaNeed[]> {
  const fix = await prisma.contentFix.findFirst({
    select: { media: true },
    where: { id: fixId, mediaOwedAt: { not: null }, status: "proposed" },
  });

  if (!fix) {
    return [];
  }

  return readContentFixMedia(fix.media).flatMap(({ need, result }) =>
    result === null ? [need] : [],
  );
}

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
}): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const [fix] = await tx.$queryRaw<{ media: unknown }[]>(sql`
      SELECT media FROM content_fixes WHERE id = ${fixId}::uuid
        AND status = 'proposed' AND voice_owed_at IS NOT NULL FOR UPDATE`);

    if (!fix) {
      return;
    }

    const media = readContentFixMedia(fix.media);
    const item = media.find(({ need }) => need.key === key);

    if (!item || item.result !== null) {
      return;
    }

    if (result !== "failed" && (result.key !== key || result.kind !== item.need.kind)) {
      throw new Error(`Result does not match media ${key} on content fix ${fixId}`);
    }

    const updated = media.map((entry) =>
      entry === item ? { ...entry, result, ...(problems && { problems }) } : entry,
    );

    await tx.contentFix.update({
      data: {
        media: updated,
        ...(updated.every((entry) => entry.result && entry.result !== "failed")
          ? { mediaOwedAt: null }
          : {}),
      },
      where: { id: fixId },
    });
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
  const fix = await prisma.contentFix.findUnique({ select: { media: true }, where: { id: fixId } });
  const item = fix ? readContentFixMedia(fix.media).find(({ need }) => need.key === key) : null;

  return item?.result && item.result !== "failed" && item.result.kind === "clip"
    ? item.result.url
    : null;
}

/**
 * Internal workflow bridge: saves a voiced clip on the fix. A clip the fix no longer takes is
 * deleted; a replay of a save that already went through finds its own clip and keeps it.
 */
export async function saveFixClip({
  candidate,
  fixId,
  need,
}: {
  candidate: ClipCandidate;
  fixId: string;
  need: ClipNeed;
}): Promise<void> {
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

  if ((await findSavedFixClipUrl({ fixId, key: need.key })) !== candidate.url) {
    await deleteStoredFile({ url: candidate.url });
  }
}

function iconRunId({ fixId, key }: { fixId: string; key: string }): string {
  return `content-fix:${fixId}:${key}`;
}

export async function produceFixIdeaIcon({
  fixId,
  media,
}: {
  fixId: string;
  media: Extract<ContentFixMediaNeed, { kind: "ideaIcon" }>;
}): Promise<ProducedContentFixMedia | "failed"> {
  const need = toIconNeed(media.need);

  if (!need) {
    return "failed";
  }

  const runId = iconRunId({ fixId, key: media.key });
  const [claim] = await claimLessonIcons({ needs: [need], runId });

  if (!claim) {
    return "failed";
  }

  // Lessons skip a name that failed to draw, but a fix asks for it on purpose, so it draws it again.
  const reclaimed = await prisma.lessonIcon.updateMany({
    data: { runId, status: "running" },
    where: { id: claim.iconId, status: "failed" },
  });

  if (claim.claimed || reclaimed.count > 0) {
    await drawLessonIcon({ iconId: claim.iconId, need });
  }

  const icon = await prisma.lessonIcon.findUnique({
    select: { status: true, url: true },
    where: { id: claim.iconId },
  });

  if (icon?.status === "running") {
    throw new Error(`The idea icon ${claim.iconId} is still being drawn.`);
  }

  return icon?.status === "completed" && icon.url
    ? { iconId: claim.iconId, key: media.key, kind: "ideaIcon", url: icon.url }
    : "failed";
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

/**
 * A screen without its example box still teaches, so marks that can't be made never hold a fix:
 * the result marks nothing new, and each screen keeps the quotes that still fit.
 */
function withoutMarks(need: MarksNeed): ProducedContentFixMedia {
  return { key: need.key, kind: "marks", screens: [] };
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
  const icon = need.kind === "ideaIcon" ? toIconNeed(need.need) : null;

  if (icon) {
    const row = await prisma.lessonIcon.findUnique({
      select: { id: true },
      where: { name: icon.name, runId: iconRunId({ fixId, key: need.key }) },
    });

    if (row) {
      await failLessonIcon(row.id);
    }
  }

  await recordFixMedia({
    fixId,
    key: need.key,
    problems,
    result: need.kind === "marks" ? withoutMarks(need) : "failed",
  });
}
