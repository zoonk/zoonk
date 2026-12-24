import {
  type TransactionClient,
  USAGE_KINDS,
  type UsageKind,
  and,
  isSameId,
  or,
  param,
  preparedRead,
  prisma,
} from "@zoonk/db";
import { getCallExposureMicros } from "../../language/conversations/_utils/live-call-money";
import { FREE_LESSON_LIMIT, USAGE_WINDOW_MS } from "../limits";
import { countActiveGoals } from "./active-goals-left";
import { loadRollingUsage } from "./rolling-usage";
import { getUsagePeriodStarts } from "./usage-periods";

type LessonStartUsage = {
  count: number;
  latest: readonly Date[];
  prepared: number;
  latestPrepared: readonly Date[];
};

export type UsageCounts = {
  callSpend: readonly { at: Date; amount: number }[];
  activeGoals: number;
  lessonStarts: LessonStartUsage;
  day: number;
  generatedTotal: number;
  lastUsedAt: Date | null;
  rollingClaims: readonly { at: Date; amount: number }[];
  usedLast30Days: number;
  /** Includes held reservations as well as used seconds. */
  secondsLast30Days: number;
  /** Includes held reservations as well as used seconds. */
  secondsToday: number;
  spentTodayMicros: number;
  total: number;
};

type KindUsage = Omit<
  UsageCounts,
  "callSpend" | "activeGoals" | "lessonStarts" | "spentTodayMicros"
>;

export type UsageTotals = {
  callSpend: readonly { at: Date; amount: number }[];
  activeGoals: number;
  lessonStarts: LessonStartUsage;
  kinds: ReadonlyMap<UsageKind, KindUsage>;
  spentTodayMicros: number;
};

const NO_USAGE: KindUsage = {
  day: 0,
  generatedTotal: 0,
  lastUsedAt: null,
  rollingClaims: [],
  secondsLast30Days: 0,
  secondsToday: 0,
  total: 0,
  usedLast30Days: 0,
};

function getLatest(dates: readonly (Date | null)[]): Date | null {
  return dates.reduce<Date | null>(
    (latest, date) => (date && (!latest || date > latest) ? date : latest),
    null,
  );
}

const USAGE_VALUES = { sponsorId: param.uuidOrNull, userId: param.uuid } as const;

/** Reservations count until they expire, so one held past this moment counts and none passes every date. */
const COUNTS_NO_RESERVATION = new Date("9999-12-31");

const readUsageByKind = preparedRead({ ...USAGE_VALUES, heldAfter: param.date }, (values) =>
  prisma.orm.public.UsageRecord.where({ userId: values.userId })
    .where((row, tools) =>
      and(
        isSameId(tools, row.sponsorOrganizationId, values.sponsorId),
        or(row.expiresAt.isNull(), row.expiresAt.gt(values.heldAfter)),
        row.releasedAt.isNull(),
      ),
    )
    .groupBy("kind", "generated")
    .prepared.aggregate((group) => ({ count: group.count(), lastUsedAt: group.max("createdAt") })),
);

const readUsageSince = preparedRead(
  { ...USAGE_VALUES, heldAfter: param.date, since: param.date },
  (values) =>
    prisma.orm.public.UsageRecord.where({ userId: values.userId })
      .where((row, tools) =>
        and(
          isSameId(tools, row.sponsorOrganizationId, values.sponsorId),
          or(row.expiresAt.isNull(), row.expiresAt.gt(values.heldAfter)),
          row.createdAt.gte(values.since),
          row.releasedAt.isNull(),
        ),
      )
      .groupBy("kind")
      .prepared.aggregate((group) => ({ count: group.count(), seconds: group.sum("seconds") })),
);

const readSpendSince = preparedRead({ ...USAGE_VALUES, since: param.date }, (values) =>
  prisma.orm.public.UsageRecord.where({ userId: values.userId })
    .where((row, tools) =>
      and(
        isSameId(tools, row.sponsorOrganizationId, values.sponsorId),
        row.createdAt.gte(values.since),
      ),
    )
    .prepared.aggregate((total) => ({ costMicros: total.sum("costMicros") })),
);

const readCallsSince = preparedRead({ since: param.date, userId: param.uuid }, (values) =>
  prisma.orm.public.LiveCallConnection.where((row) =>
    and(row.createdAt.gt(values.since), row.userId.eq(values.userId)),
  )
    .orderBy((row) => row.createdAt.desc())
    .prepared.all(),
);

/** The learner's own usage, or what `sponsorId` paid for them: neither counts against the other. */
export async function loadUsageTotals({
  includeReservations = true,
  client,
  now,
  sponsorId = null,
  userId,
}: {
  includeReservations?: boolean;
  client: TransactionClient;
  now: Date;
  sponsorId?: string | null;
  userId: string;
}): Promise<UsageTotals> {
  const starts = getUsagePeriodStarts(now);

  const heldAfter = includeReservations ? now : COUNTS_NO_RESERVATION;

  const [allTime, rolling, today, activeGoals, connections, spend] = await Promise.all([
    readUsageByKind({ heldAfter, sponsorId, userId }, client),
    loadRollingUsage({ client, includeReservations, now, sponsorId, userId }),
    readUsageSince({ heldAfter, since: starts.day, sponsorId, userId }, client),
    countActiveGoals({ db: client, sponsorId, userId }),
    readCallsSince({ since: starts.rolling30Days, userId }, client),
    readSpendSince({ since: starts.day, sponsorId, userId }, client),
  ]);

  const dayOf = new Map(today.map((group) => [group.kind, group]));

  const groupsByKind = Map.groupBy(allTime, (group) => group.kind);

  const kinds = new Map(
    Object.values(USAGE_KINDS).map((kind): [UsageKind, KindUsage] => {
      const groups = groupsByKind.get(kind) ?? [];
      const window = rolling.get(kind);
      const day = dayOf.get(kind);

      return [
        kind,
        {
          day: day?.count ?? 0,
          generatedTotal: groups
            .filter((group) => group.generated)
            .reduce((sum, group) => sum + group.count, 0),
          lastUsedAt: getLatest(groups.map((group) => group.lastUsedAt)),
          rollingClaims: window?.claims ?? [],
          secondsLast30Days: window?.seconds ?? 0,
          secondsToday: day?.seconds ?? 0,
          total: groups.reduce((sum, group) => sum + group.count, 0),
          usedLast30Days: window?.count ?? 0,
        },
      ];
    }),
  );

  return {
    activeGoals,
    callSpend: connections.map((connection) => ({
      amount: getCallExposureMicros({ connection, now }),
      at: connection.createdAt,
    })),
    kinds,
    lessonStarts: {
      count: rolling.get("lessonStart")?.count ?? 0,
      latest: (rolling.get("lessonStart")?.claims ?? []).map((row) => row.at),
      latestPrepared: (rolling.get("lessonPreparation")?.claims ?? []).map((row) => row.at),
      prepared: rolling.get("lessonPreparation")?.count ?? 0,
    },
    spentTodayMicros: spend.costMicros ?? 0,
  };
}

export function getUsageCounts(totals: UsageTotals, kind: UsageKind): UsageCounts {
  return {
    ...(totals.kinds.get(kind) ?? NO_USAGE),
    activeGoals: totals.activeGoals,
    callSpend: totals.callSpend,
    lessonStarts: totals.lessonStarts,
    spentTodayMicros: totals.spentTodayMicros,
  };
}

export async function countUsage({
  client,
  kind,
  now,
  sponsorId,
  userId,
}: {
  client: TransactionClient;
  kind: UsageKind;
  now: Date;
  sponsorId?: string | null;
  userId: string;
}): Promise<UsageCounts> {
  return getUsageCounts(await loadUsageTotals({ client, now, sponsorId, userId }), kind);
}

/** The totals once one more use is recorded now. */
export function addUsage({
  costMicros,
  generated,
  kind,
  now,
  totals,
}: {
  costMicros: number;
  generated: boolean;
  kind: UsageKind;
  now: Date;
  totals: UsageTotals;
}): UsageTotals {
  const used = totals.kinds.get(kind) ?? NO_USAGE;

  return {
    ...totals,
    kinds: new Map([
      ...totals.kinds,
      [
        kind,
        {
          ...used,
          day: used.day + 1,
          generatedTotal: used.generatedTotal + (generated ? 1 : 0),
          lastUsedAt: now,
          rollingClaims: [{ amount: 1, at: now }, ...used.rollingClaims],
          total: used.total + 1,
          usedLast30Days: used.usedLast30Days + 1,
        },
      ],
    ]),
    lessonStarts:
      kind === "lessonStart"
        ? {
            ...totals.lessonStarts,
            count: totals.lessonStarts.count + 1,
            latest: [now, ...totals.lessonStarts.latest]
              .toSorted((a, b) => b.getTime() - a.getTime())
              .slice(0, FREE_LESSON_LIMIT),
          }
        : totals.lessonStarts,
    spentTodayMicros: totals.spentTodayMicros + costMicros,
  };
}

export function promotePreparedUsage({
  now,
  preparedAt,
  totals,
}: {
  now: Date;
  preparedAt: Date;
  totals: UsageTotals;
}): UsageTotals {
  const usage = totals.lessonStarts;
  const inWindow = preparedAt.getTime() > now.getTime() - USAGE_WINDOW_MS;

  return {
    ...totals,
    lessonStarts: {
      ...usage,
      count: usage.count + 1,
      latest: [now, ...usage.latest]
        .toSorted((a, b) => b.getTime() - a.getTime())
        .slice(0, FREE_LESSON_LIMIT),
      latestPrepared: usage.latestPrepared.filter(
        (_, index) =>
          index !==
          usage.latestPrepared.findIndex((date) => date.getTime() === preparedAt.getTime()),
      ),
      prepared: Math.max(0, usage.prepared - Number(inWindow)),
    },
  };
}
