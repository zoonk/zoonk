import "server-only";
import { randomUUID } from "node:crypto";
import { groupBrandTickets } from "@zoonk/ai/tasks/brands/group-brand-tickets";
import { type TransactionClient } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { normalizeString } from "@zoonk/utils/string";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { type BrandActor, getBrandActor } from "../_utils/brand-actor";
import { holdCompanyWork } from "../billing/hold-company-work";
import { settleHold } from "../billing/holds";
import { withTeamLocked } from "../team/lock-team";
import { ticketSubjects } from "./ticket-subjects";

const IMPORT_MICROS = 20_000;

const MATCH_LIMIT = 100;

async function pageLanguage(tx: TransactionClient, { organizationId, userId }: BrandActor) {
  const site = await tx.brandSite.findUnique({
    select: { languages: true },
    where: {
      claimedAt: { not: null },
      organization: { members: { some: { role: { in: ["admin", "owner"] }, userId } } },
      organizationId,
      removedAt: null,
      state: "ready",
    },
  });

  return site?.languages[0];
}

async function reserveImport(actor: BrandActor) {
  const { organizationId } = actor;
  const identifier = `brand-tickets:${organizationId}`;

  return withTeamLocked(organizationId, async (tx) => {
    const language = await pageLanguage(tx, actor);

    if (!language) {
      return { status: "notFound" as const };
    }

    if (await tx.verification.findFirst({ where: { expiresAt: { gt: new Date() }, identifier } })) {
      return { status: "limited" as const };
    }

    await tx.verification.create({
      data: { expiresAt: new Date(Date.now() + MS_PER_DAY), identifier, value: randomUUID() },
    });

    const problems = await tx.brandProblem.findMany({
      orderBy: [
        { starterPosition: { nulls: "last", sort: "asc" } },
        { ticketCount: "desc" },
        { id: "asc" },
      ],
      select: { id: true, identityKey: true, title: true },
      take: MATCH_LIMIT,
      where: { language, organizationId },
    });

    return { language, problems, status: "ready" as const };
  });
}

export async function importBrandTickets({
  csv,
  organizationId: id,
}: {
  csv: string;
  organizationId?: string;
}) {
  const actor = await getBrandActor({ organizationId: id, role: "admin" });

  if (actor.status !== "ready") {
    return actor;
  }

  const sample = ticketSubjects(csv);

  if (!sample) {
    return { status: "invalid" as const };
  }

  const admission = await reserveImport(actor);

  if (admission.status !== "ready") {
    return admission;
  }

  const { language, problems } = admission;
  const { organizationId } = actor;

  const holdId = await holdCompanyWork({
    costMicros: IMPORT_MICROS,
    id: `tickets:${randomUUID()}`,
    organizationId,
  });

  const { data, provenance } = await groupBrandTickets({
    analytics: { contentScope: "personal", distinctId: actor.userId, ...(holdId && { holdId }) },
    existing: problems.map((problem) => problem.title),
    language,
    tickets: sample.tickets,
  }).finally(() => holdId && settleHold(holdId));

  const counts = new Map<string, { title: string; count: number }>();

  for (const group of data.groups) {
    const existing = group.existing === null ? null : problems[group.existing];
    const identityKey = existing?.identityKey ?? normalizeString(group.question);

    if (identityKey) {
      counts.set(identityKey, {
        count: (counts.get(identityKey)?.count ?? 0) + group.tickets.length,
        title: group.question,
      });
    }
  }

  return withTeamLocked(organizationId, async (tx) => {
    if ((await pageLanguage(tx, actor)) !== language) {
      return { status: "notFound" as const };
    }

    const selected = await Promise.all(
      [...counts].map(([identityKey, { title, count }]) => {
        const key = { identityKey, language, organizationId };

        return tx.brandProblem.upsert({
          create: {
            ...key,
            ...toProvenanceData(provenance),
            answerable: false,
            summary: title,
            ticketCount: count,
            title,
          },
          select: { id: true, identityKey: true, title: true },
          update: { ticketCount: { increment: count } },
          where: { organizationLanguageIdentity: key },
        });
      }),
    );

    const grouped = selected
      .map(({ id: problemId, title, identityKey }) => ({
        count: counts.get(identityKey)?.count ?? 0,
        problemId,
        title,
      }))
      .toSorted((first, second) => second.count - first.count);

    return {
      grouped,
      read: sample.tickets.length,
      status: "imported" as const,
      total: sample.total,
    };
  });
}
