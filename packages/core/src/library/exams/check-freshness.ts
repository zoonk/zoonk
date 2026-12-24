import "server-only";
import { found, prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { addDays } from "../../plans/path/plan-date";
import { checksProductPage } from "../products/product-pages";
import { findNewestReleaseSearch, isReleasesPageUnread } from "../products/product-releases";
import {
  getNextExamCheck,
  getNextSourceCheck,
  getSourceValidUntil,
} from "../sources/freshness-schedule";
import { type ReadScan } from "../sources/read-public-pdf";
import { SOURCE_COLUMNS } from "../sources/source-columns";
import { sourceStructureSchema } from "../sources/source-contract";
import { type SourceToLookUp } from "../sources/source-lookup-identity";
import { toLookupToRepeat } from "../sources/source-lookups";
import { type OwedSourceChange, getOwedSourceChange } from "../sources/unnoticed-changes";
import { refreshWebSource } from "../sources/web-sources";
import {
  countActiveExamGoals,
  countActiveSourceGoals,
  countNextEditionGoals,
  hasActiveProductGoals,
} from "./exam-learners";
import { readBlueprintContent } from "./save-exam-blueprint";

export type FreshnessTarget =
  | { examBlueprintId: string; kind: "exam" }
  | { kind: "source"; sourceId: string };

export type FreshnessStopReason = "examPassed" | "missing" | "noLearners" | "noUrl" | "replaced";

export type SourceChange = OwedSourceChange & { language: string; sourceId: string; title: string };

export type FreshnessCheck =
  | { reason: FreshnessStopReason; status: "stopped" }
  | {
      blueprintUpdate: { examBlueprintId: string } | null;
      /** A guideline whose lookup is 30 days old, searched again for a newer edition. */
      editionCheck: SourceToLookUp | null;
      /** A shared exam with learners and no exam day ahead, whose days the organizer may have set. */
      examDays: { examBlueprintId: string } | null;
      nextCheckAt: string;
      nextNotice: { examBlueprintId: string } | null;
      /** Products whose releases page's text isn't the one their releases were read from. */
      releasesUpdate: { productIds: string[] } | null;
      sourceChange: SourceChange | null;
      status: "scheduled";
    };

const NEXT_NOTICE_SEARCH_DAYS = 7;

async function refreshSafely({ sourceId, readScan }: { sourceId: string; readScan?: ReadScan }) {
  const { data, error } = await safeAsync(() => refreshWebSource(sourceId, readScan));

  if (error) {
    logWarning(`Freshness check for source ${sourceId} failed; retrying at the next check.`, error);
  }

  return data;
}

function getRegistrationStart(dates: { date: string; kind: string }[]): Date | null {
  const start = dates.find((date) => date.kind === "registrationStart");
  return start ? new Date(`${start.date}T00:00:00.000Z`) : null;
}

function getExamStopReason({
  learners,
  stop,
  url,
}: {
  learners: number;
  stop: "examPassed" | null;
  url: string | null | undefined;
}): FreshnessStopReason | null {
  if (stop) {
    return stop;
  }

  if (learners === 0) {
    return "noLearners";
  }

  return url ? null : "noUrl";
}

function getSourceStopReason({
  inUse,
  replaced,
  url,
}: {
  inUse: boolean;
  replaced: boolean;
  url: string | null | undefined;
}): FreshnessStopReason | null {
  if (replaced) {
    return "replaced";
  }

  if (!url) {
    return "noUrl";
  }

  return inUse ? null : "noLearners";
}

/**
 * A lesson linked to the source or a practice question in use written from it keeps it checked
 * with no goal active, since the next learner to open it reads what it says now.
 */
async function isBuiltOn(sourceId: string): Promise<boolean> {
  const [lesson, item] = await Promise.all([
    prisma.orm.public.LessonSource.where({ sourceId }).select("lessonId").first(),
    prisma.orm.public.Item.where({ retiredAt: null, sourceId }).select("id").first(),
  ]);

  return Boolean(lesson ?? item);
}

async function findEditionCheck({
  now,
  source,
}: {
  now: Date;
  source: { id: string; structure: unknown };
}): Promise<SourceToLookUp | null> {
  if (sourceStructureSchema.safeParse(source.structure).data?.topic !== "guideline") {
    return null;
  }

  const oldest = await prisma.orm.public.SourceLookup.where({
    kind: "guideline",
    sourceId: source.id,
  })
    .orderBy((row) => row.checkedAt.asc())
    .first();

  const isStale =
    oldest && getSourceValidUntil({ fetchedAt: oldest.checkedAt, topic: "guideline" }) <= now;

  return isStale ? toLookupToRepeat(oldest) : null;
}

function getNextCheckAfterRefresh({
  now,
  refreshed,
  scheduled,
}: {
  now: Date;
  refreshed: boolean;
  scheduled: Date;
}): Date {
  return refreshed ? scheduled : new Date(now.getTime() + MS_PER_DAY);
}

async function searchNextNotice({
  examBlueprintId,
  examDate,
  now,
}: {
  examBlueprintId: string;
  examDate: Date;
  now: Date;
}): Promise<FreshnessCheck> {
  const waiting = await countNextEditionGoals({ after: examDate, examBlueprintId });
  const nextCheckAt = waiting > 0 ? addDays(now, NEXT_NOTICE_SEARCH_DAYS) : null;

  await found(
    prisma.orm.public.ExamBlueprint.where({ id: examBlueprintId }).updateAll({ nextCheckAt }),
  );

  if (!nextCheckAt) {
    return { reason: "examPassed", status: "stopped" };
  }

  return {
    blueprintUpdate: null,
    editionCheck: null,
    examDays: null,
    nextCheckAt: nextCheckAt.toISOString(),
    nextNotice: { examBlueprintId },
    releasesUpdate: null,
    sourceChange: null,
    status: "scheduled",
  };
}

async function checkExam({
  readScan,
  examBlueprintId,
  now,
}: {
  readScan?: ReadScan;
  examBlueprintId: string;
  now: Date;
}): Promise<FreshnessCheck> {
  const blueprint = await prisma.orm.public.ExamBlueprint.where({ id: examBlueprintId })
    .include("source", (source) => source.select("contentHash", "id", "url"))
    .first();

  if (!blueprint) {
    return { reason: "missing", status: "stopped" };
  }

  const content = readBlueprintContent(blueprint);

  const schedule = getNextExamCheck({
    dates: {
      examDate: blueprint.examDate,
      registrationEndsAt: blueprint.registrationEndsAt,
      registrationStartsAt: getRegistrationStart(content.edition.dates),
    },
    now,
  });

  if (schedule.stop === "examPassed" && blueprint.examDate) {
    return searchNextNotice({ examBlueprintId: blueprint.id, examDate: blueprint.examDate, now });
  }

  const learners = await countActiveExamGoals(blueprint.id);
  const reason = getExamStopReason({ learners, stop: schedule.stop, url: blueprint.source?.url });

  if (reason || !blueprint.source || !schedule.nextCheckAt) {
    await found(
      prisma.orm.public.ExamBlueprint.where({ id: blueprint.id }).updateAll({ nextCheckAt: null }),
    );

    return { reason: reason ?? "noUrl", status: "stopped" };
  }

  const refresh = await refreshSafely({ readScan, sourceId: blueprint.source.id });
  const sourceHash = refresh?.source.contentHash ?? blueprint.source.contentHash;

  const nextCheckAt = getNextCheckAfterRefresh({
    now,
    refreshed: Boolean(refresh),
    scheduled: schedule.nextCheckAt,
  });

  const updated = await found(
    prisma.orm.public.ExamBlueprint.where({ id: blueprint.id }).updateAll({ nextCheckAt }),
  );

  const { edition } = readBlueprintContent(updated);
  const isBehind = sourceHash !== edition.sourceHash && sourceHash !== edition.setAside?.sourceHash;

  return {
    blueprintUpdate: isBehind ? { examBlueprintId: blueprint.id } : null,
    editionCheck: null,
    examDays:
      blueprint.ownerId === null && !blueprint.examDate ? { examBlueprintId: blueprint.id } : null,
    nextCheckAt: nextCheckAt.toISOString(),
    nextNotice: null,
    releasesUpdate: null,
    sourceChange: null,
    status: "scheduled",
  };
}

async function checkSource({
  readScan,
  now,
  sourceId,
}: {
  readScan?: ReadScan;
  now: Date;
  sourceId: string;
}): Promise<FreshnessCheck> {
  const [source, learners, builtOn, products] = await Promise.all([
    prisma.orm.public.Source.where({ id: sourceId })
      .select(...SOURCE_COLUMNS)
      .first(),
    countActiveSourceGoals(sourceId),
    isBuiltOn(sourceId),
    prisma.orm.public.Product.where(checksProductPage(sourceId))
      .where({ archivedAt: null })
      .select("id", "releasesHash", "releasesSourceId", "unreadableReleasesHash")
      .all(),
  ]);

  if (!source) {
    return { reason: "missing", status: "stopped" };
  }

  const reason = getSourceStopReason({
    inUse: learners > 0 || builtOn,
    replaced: source.replacedById !== null,
    url: source.url,
  });

  if (reason) {
    await found(prisma.orm.public.Source.where({ id: source.id }).updateAll({ nextCheckAt: null }));
    return { reason, status: "stopped" };
  }

  const refresh = await refreshSafely({ readScan, sourceId: source.id });

  const nextCheckAt = getNextCheckAfterRefresh({
    now,
    refreshed: Boolean(refresh),
    scheduled: getNextSourceCheck({
      now,
      validUntil: refresh?.source.validUntil ?? source.validUntil,
    }),
  });

  await found(prisma.orm.public.Source.where({ id: source.id }).updateAll({ nextCheckAt }));

  // A releases page is read for its releases, never turned into a notice for learners. A product
  // whose checked page this is, its releases page or its docs, is read again too while its newest
  // release's own page is due, such as after an outage; either only while the product itself has
  // active learners, since one shared page passes the check for all its products.
  const contentHash = refresh?.source.contentHash ?? source.contentHash;
  const releasesOf = products.filter((product) => product.releasesSourceId === source.id);

  const due = await Promise.all(
    products.map(
      async (product) =>
        ((releasesOf.includes(product) && isReleasesPageUnread({ contentHash, product })) ||
          (await findNewestReleaseSearch(product.id)) !== null) &&
        (await hasActiveProductGoals(product.id)),
    ),
  );

  const unread = products.filter((_, index) => due[index]);

  const owed = getOwedSourceChange(refresh?.source ?? source);

  return {
    blueprintUpdate: null,
    editionCheck: await findEditionCheck({ now, source }),
    examDays: null,
    nextCheckAt: nextCheckAt.toISOString(),
    nextNotice: null,
    releasesUpdate: unread.length > 0 ? { productIds: unread.map((product) => product.id) } : null,
    sourceChange:
      releasesOf.length === 0 && owed
        ? { ...owed, language: source.language, sourceId: source.id, title: source.title }
        : null,
    status: "scheduled",
  };
}

export function checkFreshness({
  readScan,
  now = new Date(),
  target,
}: {
  readScan?: ReadScan;
  now?: Date;
  target: FreshnessTarget;
}): Promise<FreshnessCheck> {
  return target.kind === "exam"
    ? checkExam({ examBlueprintId: target.examBlueprintId, now, readScan })
    : checkSource({ now, readScan, sourceId: target.sourceId });
}
