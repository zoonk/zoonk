import "server-only";
import { prisma } from "@zoonk/db";
import { readContentFixMedia } from "../../content-fixes/media-schema";
import { readAiPrice } from "./_utils/ai-price";
import { holdCompanyWork } from "./hold-company-work";

/** A picture is planned, drawn and checked, and drawn once more when its check rejects it. */
const PICTURE_MICROS = 100_000;
const SMALL_MEDIA_MICROS = 10_000;

/**
 * Before the pictures and audio a change needs are made. A company pays for its own changes', so
 * while its limit is full, or once its plan ended, they wait and the follow-up that owes them stays.
 * What a tool asked for waits for a person's yes first.
 */
export async function holdFixMedia(
  fixId: string,
): Promise<{ holdId: string | null; status: "ready" } | { status: "waiting" }> {
  const fix = await prisma.contentFix.findUnique({
    select: {
      media: true,
      mediaOwedAt: true,
      mediaUnconfirmed: true,
      organizationId: true,
      status: true,
    },
    where: { id: fixId },
  });

  if (fix?.mediaUnconfirmed) {
    return { status: "waiting" };
  }

  // Staff's changes are Zoonk's, and one already decided makes nothing.
  if (
    !fix?.organizationId ||
    !fix.mediaOwedAt ||
    fix.status !== "proposed" ||
    readAiPrice() === null
  ) {
    return { holdId: null, status: "ready" };
  }

  const costMicros = readContentFixMedia(fix.media)
    .filter(({ result }) => result === null)
    .reduce(
      (sum, { need }) => sum + (need.kind === "picture" ? PICTURE_MICROS : SMALL_MEDIA_MICROS),
      0,
    );

  const work = await holdCompanyWork({
    costMicros,
    id: `fix:${fixId}:${fix.mediaOwedAt.getTime()}`,
    organizationId: fix.organizationId,
  });

  return work.status === "held" ? { holdId: work.holdId, status: "ready" } : { status: "waiting" };
}
