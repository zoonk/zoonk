import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getAdminAccess } from "../../users/get-admin-access";
import { type ExamEdition } from "./blueprint-contract";
import { type ExamDaysSkip, WEEKLY_INTERVAL_DAYS, findLookupSkip } from "./record-exam-days";
import { readBlueprintContent } from "./save-exam-blueprint";

type ExamDaysFound = NonNullable<NonNullable<ExamEdition["expectedFrom"]>["found"]>;

/** What staff see of an exam's days lookup: the last one, and whether Check now runs the next. */
type SkipReason = ExamDaysSkip | "dated" | "noNotice";

export type ExamDaysLookupView = {
  checkedAt: Date | null;
  /** The days the last lookup found: the edition's own, or the basis of an estimate. */
  days: string[];
  found: ExamDaysFound | null;
  next:
    | { status: "ready" }
    | { at: Date; status: "waiting" }
    | { reason: SkipReason; status: "skipped" };
  /** A lookup claimed after the last finished one, running now or, past its window, stopped. */
  started: { at: Date; stopped: boolean } | null;
};

function toFoundDays({ edition, found }: { edition: ExamEdition; found: ExamDaysFound | null }) {
  if (found === "official") {
    return edition.dates.filter((date) => date.kind === "exam").map((date) => date.date);
  }

  if (found === "estimate") {
    return (edition.expectedFrom?.dates ?? [])
      .filter((date) => date.kind === "exam")
      .map((date) => date.date);
  }

  return [];
}

function toDate(value: string | undefined): Date | null {
  return value ? new Date(value) : null;
}

/**
 * `checkExam` stops before the lookup without a notice to check, and looks one up only while the
 * exam has no date.
 */
async function findCheckNowSkip({
  blueprint,
  edition,
  now,
}: {
  blueprint: {
    examDate: Date | null;
    id: string;
    ownerId: string | null;
    source: { url: string | null } | null;
  };
  edition: ExamEdition;
  now: Date;
}): Promise<SkipReason | null> {
  const skip = await findLookupSkip({ blueprint, edition, now });

  if (skip) {
    return skip;
  }

  if (blueprint.examDate) {
    return "dated";
  }

  return blueprint.source?.url ? null : "noNotice";
}

function toNextLookup({
  claimEnds,
  now,
  skip,
}: {
  claimEnds: Date | null;
  now: Date;
  skip: SkipReason | null;
}): ExamDaysLookupView["next"] {
  if (skip) {
    return { reason: skip, status: "skipped" };
  }

  return claimEnds && claimEnds > now ? { at: claimEnds, status: "waiting" } : { status: "ready" };
}

/** For the admin exam page: the same conditions `findExamDaysLookup` claims under for Check now. */
export async function getExamDaysLookupForAdmin(
  examBlueprintId: string,
): Promise<ExamDaysLookupView | null> {
  if ((await getAdminAccess()) !== "ready") {
    return null;
  }

  const blueprint = await prisma.orm.public.ExamBlueprint.where({ id: examBlueprintId })
    .include("source", (source) => source.select("url"))
    .first();

  if (!blueprint) {
    return null;
  }

  const now = new Date();
  const { edition } = readBlueprintContent(blueprint);
  const checkedAt = toDate(edition.expectedFrom?.checkedAt);
  const claimedAt = toDate(edition.expectedFrom?.claimedAt);
  const found = checkedAt ? (edition.expectedFrom?.found ?? null) : null;

  const claimEnds = claimedAt
    ? new Date(claimedAt.getTime() + WEEKLY_INTERVAL_DAYS * MS_PER_DAY)
    : null;

  const isUnfinished = claimedAt !== null && (!checkedAt || claimedAt > checkedAt);

  return {
    checkedAt,
    days: toFoundDays({ edition, found }),
    found,
    next: toNextLookup({
      claimEnds,
      now,
      skip: await findCheckNowSkip({ blueprint, edition, now }),
    }),
    started: isUnfinished ? { at: claimedAt, stopped: !claimEnds || claimEnds <= now } : null,
  };
}
