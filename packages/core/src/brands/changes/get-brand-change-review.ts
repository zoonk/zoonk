import "server-only";
import { BRAND_READ_SCOPE } from "@zoonk/auth/brand-access-contract";
import { BRAND_PRICES } from "@zoonk/company-prices/brand-amounts";
import {
  type ContentFix,
  type ContentFixStatus,
  type ContentFixUnit,
  db,
  eq,
  foundRow,
  tables,
} from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";
import { brandTeamTag } from "../../cache/tags";
import { DASHBOARD_CLIENT } from "../../companies/company-caller";
import { getCompanyEditor } from "../../companies/get-company-editor";
import { AUTHOR, nameAuthors } from "../../companies/name-authors";
import { withoutTeamOnly } from "../../content-fixes/_utils/team-only-batches";
import { type StoredChange, contentFixChangesSchema } from "../../content-fixes/contract";
import { readContentFixMedia } from "../../content-fixes/media-schema";
import { getMemberSession, getSession } from "../../users/get-session";
import { type BrandRefusal } from "../_utils/brand-actor";
import { isCompanyFull } from "../billing/full-bills";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { siteUrl } from "../sites/site-url";
import { holdsRole } from "../team/roles";
import { canGoBack } from "./_utils/can-undo";
import { createdTitle } from "./_utils/created-title";
import { type NewMedia, listDrawn, listNewMedia } from "./_utils/new-media";
import { type ReviewItem } from "./_utils/review-item";
import { toReviewItems } from "./_utils/review-items";
import { loadReviewNames } from "./_utils/review-names";
import { digestReview } from "./decide-brand-changes";
import { getReviewUrl } from "./review-url";

export type { NewMedia } from "./_utils/new-media";
export type { LookSampleWords, ReviewItem, ReviewPart, ScreenPicture } from "./_utils/review-item";
export type { ReviewLine } from "./_utils/screen-lines";

export type ReviewedChange = {
  id: string;
  items: ReviewItem[];
  /**
   * `needed`: nobody said yes to making it yet. `failed`: a picture couldn't be drawn, so it can't be
   * approved as it is.
   */
  media: "failed" | "needed" | "ready" | "waiting";
  newMedia: NewMedia[];
  status: ContentFixStatus;
  /** Null for the page itself and the company's own details. */
  title: string | null;
  unit: ContentFixUnit;
};

export type BrandChangeReview = {
  canApprove: boolean;
  /** Everything in it is live and can go back to what it was; a lesson written again can't. */
  canUndo: boolean;
  changes: ReviewedChange[];
  company: { color: string | null; logo: string | null; name: string };
  /** What writing its lessons again is expected to add to the bill; 0 when it writes none. */
  costCents: number;
  /**
   * What our AI is expected to add to the bill for the lessons it brings, their pictures included: 0
   * for lessons sent whole. Null when it brings none, or nothing waits.
   */
  newLessonsCents: number | null;
  /** What making the media nobody said yes to is expected to add to the bill; 0 when there's none. */
  mediaCents: number;
  /** Changes whose pictures aren't drawn yet wait for room under the company's limit. */
  limitReached: boolean;
  /** This person approved some that a crash left unapplied. */
  finishing: boolean;
  hasPasskey: boolean;
  /** This person, or their AI, proposed it, so they can take it back. */
  isYours: boolean;
  organizationId: string;
  proposer: { image: string | null; name: string } | null;
  reason: string;
  /** Said instead of `reason`, which stays empty when its words would name something private. */
  cause: "teamDocument" | null;
  /** This review in the company's own dashboard. */
  returnTo: string;
  /** Names what this review shows, so a passkey approves that and nothing newer. */
  reviewed: string;
  status: "ready";
  /** Someone put back everything it changed. */
  undone: boolean;
  /** The tool that proposed them, such as Claude; null for a person's own edit. */
  via: string | null;
  /** The changes that can be approved now. */
  waitingIds: string[];
};

function priceUnconfirmed(fixes: readonly StoredFix[]): number {
  return fixes
    .filter((fix) => mediaState(fix) === "needed")
    .flatMap(({ media }) => listNewMedia(media))
    .filter(({ url }) => url === null)
    .reduce(
      (sum, { kind }) =>
        sum + (kind === "picture" ? BRAND_PRICES.newPictureAi : BRAND_PRICES.newRecordingAi),
      0,
    );
}

/** The rewrites a company pays for, or would; one turned down or replaced costs nothing. */
const WRITTEN_AGAIN: ReadonlySet<ContentFixStatus> = new Set(["applied", "approved", "proposed"]);

function listNewLessons(change: StoredChange): { isWritten: boolean }[] {
  if (change.op === "setScreens") {
    const { after, before } = change;
    return before.screens.length === 0 && after.screens.length > 0 ? [{ isWritten: true }] : [];
  }

  if (change.op !== "create") {
    return [];
  }

  // Our AI never writes one for the page by itself, so it costs nothing until someone asks.
  const isPage =
    change.model === "Course"
      ? change.row.kind !== undefined
      : (change.model === "Chapter" || change.model === "Lesson") && change.row.isPage === true;

  const rows =
    (change.model === "Course" && change.row.chapters.flatMap(({ lessons }) => lessons)) ||
    (change.model === "Chapter" && change.row.lessons) ||
    (change.model === "Lesson" && [change.row]) ||
    [];

  return rows.map(({ written }) => ({ isWritten: isPage || Boolean(written) }));
}

function priceNewLessons(
  fixes: readonly { changes: readonly StoredChange[]; status: ContentFixStatus }[],
  mediaCents: number,
): number | null {
  const lessons = fixes
    .filter((fix) => fix.status === "proposed")
    .flatMap((fix) => fix.changes.flatMap((change) => listNewLessons(change)));

  const unwritten = lessons.filter((lesson) => !lesson.isWritten).length;
  return lessons.length > 0 ? unwritten * BRAND_PRICES.newLessonAi + mediaCents : null;
}

type StoredFix = Pick<ContentFix, "media" | "mediaUnconfirmed" | "status">;

function mediaState({ media, mediaUnconfirmed, status }: StoredFix): ReviewedChange["media"] {
  const results = new Set(readContentFixMedia(media).map(({ result }) => result));

  if (mediaUnconfirmed && status === "proposed") {
    return "needed";
  }

  if (results.has("failed")) {
    return "failed";
  }

  return results.has(null) ? "waiting" : "ready";
}

async function findRefusal(): Promise<BrandRefusal> {
  const [account, member] = await Promise.all([getSession(), getMemberSession()]);
  return { status: account || member ? "notFound" : "unauthorized" };
}

/** A batch of a company's changes for one of its members to read, wherever they open it. */
export async function getBrandChangeReview({
  batchId,
}: {
  batchId: string;
}): Promise<BrandRefusal | BrandChangeReview> {
  "use cache: private";

  const fixes = isUuid(batchId)
    ? await db.query.contentFixes.findMany({
        orderBy: { id: "asc" },
        where: { batchId, organizationId: { isNotNull: true } },
        with: {
          proposer: { ...AUTHOR },
          revertedBy: { columns: { id: true }, where: { status: "applied" } },
        },
      })
    : [];

  const [first] = fixes;
  const organizationId = first?.organizationId;

  if (!first || !organizationId) {
    return findRefusal();
  }

  const actor = await getCompanyEditor({
    organizationId,
    role: "member",
    toolScope: BRAND_READ_SCOPE,
  });

  if (actor.status !== "ready") {
    return actor;
  }

  cacheTag(brandTeamTag(actor.organizationId));

  const shown = await withoutTeamOnly([{ batchId }], actor);

  if (shown.length === 0) {
    return { status: "notFound" };
  }

  const parsed = fixes.map((fix) => ({
    ...fix,
    changes: contentFixChangesSchema.parse(fix.changes),
  }));

  const [names, company, passkeys, client, authors] = await Promise.all([
    loadReviewNames({
      changes: parsed.flatMap((fix) => fix.changes),
      organizationId,
      units: fixes,
      viewer: actor,
    }),
    db.query.organizations
      .findFirst({
        columns: { logo: true, name: true },
        where: { id: organizationId },
        with: { brandSite: { columns: { color: true } } },
      })
      .then(foundRow),
    db.$count(tables.passkeys, eq(tables.passkeys.userId, actor.userId)),
    first.proposerClientId === DASHBOARD_CLIENT
      ? null
      : db.query.oauthClients.findFirst({
          columns: { name: true },
          where: { clientId: first.proposerClientId },
        }),
    nameAuthors(actor, [first.proposer]),
  ]);

  const rewrites = parsed
    .filter((fix) => WRITTEN_AGAIN.has(fix.status))
    .flatMap((fix) => fix.changes.filter((change) => change.op === "rewrite"));

  const waiting = fixes.filter((fix) => fix.status === "proposed" && fix.mediaOwedAt === null);

  const mediaCents = priceUnconfirmed(fixes);

  const isTeamDocument = parsed.some((fix) =>
    fix.changes.some((change) => change.op === "rewrite" && change.source.kind === "teamDocument"),
  );

  return {
    // A team's changes are approved with who gets them, on another page.
    canApprove: actor.product === "brands" && holdsRole(actor.role, "admin"),
    canUndo:
      parsed.every((fix) => fix.status === "applied" && canGoBack(fix.changes)) &&
      fixes.some((fix) => fix.revertedBy.length === 0),
    cause: isTeamDocument ? "teamDocument" : null,
    changes: parsed.map((fix) => ({
      id: fix.id,
      items: fix.changes.flatMap((change) =>
        toReviewItems(change, { ...names, drawn: listDrawn(fix.media) }),
      ),
      media: mediaState(fix),
      newMedia: listNewMedia(fix.media),
      status: fix.status,
      title: names.titles.get(fix.unitId) ?? createdTitle(fix.changes),
      unit: fix.unit,
    })),
    company: { color: company.brandSite?.color ?? null, logo: company.logo, name: company.name },
    costCents: rewrites.length * BRAND_PRICES.newLessonAi,
    finishing: fixes.some((fix) => fix.status === "approved" && fix.deciderId === actor.userId),
    hasPasskey: passkeys > 0,
    isYours: first.proposerId === actor.userId,
    limitReached: await isCompanyFull(organizationId),
    mediaCents,
    newLessonsCents: priceNewLessons(parsed, mediaCents),
    organizationId,
    proposer: authors.get(first.proposerId) ?? null,
    reason: first.reason,
    returnTo:
      actor.product === "teams"
        ? getReviewUrl({ ...actor, batchId })
        : siteUrl({ path: `${DASHBOARD_PATHS.changes}/${batchId}`, slug: actor.slug }),
    reviewed: digestReview(actor, waiting),
    status: "ready",
    undone: fixes.every((fix) => fix.revertedBy.length > 0),
    via: client?.name ?? null,
    waitingIds: waiting.map((fix) => fix.id),
  };
}
