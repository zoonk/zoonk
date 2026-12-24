import "server-only";
import { randomUUID } from "node:crypto";
import { groupBrandTickets } from "@zoonk/ai/tasks/brands/group-brand-tickets";
import { type TransactionClient, and, listOf } from "@zoonk/db";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { getProblemIdentityKey } from "../../library/identity/kinds/problem-identity";
import { type BrandActor, getBrandActor } from "../_utils/brand-actor";
import { holdBoundedCompanyWork } from "../billing/hold-company-work";
import { settleHold } from "../billing/holds";
import { hasPersonalDetails } from "../problems/_utils/personal-details";
import { withTeamLocked } from "../team/lock-team";
import { type Ticket, ticketSubjects } from "./ticket-subjects";

const IMPORT_MICROS = 20_000;

const MATCH_LIMIT = 100;
/** One that broke can be tried again after this long, and one that worked the next day. */
const READING_MINUTES = 2;

async function pageLanguage(tx: TransactionClient, { organizationId, userId }: BrandActor) {
  const site = await tx.orm.public.BrandSite.where((row) =>
    and(
      row.claimedAt.isNotNull(),
      row.organization.some((organization) =>
        organization.members.some((member) =>
          and(member.role.in(["admin", "owner"]), member.userId.eq(userId)),
        ),
      ),
      row.organizationId.eq(organizationId),
      row.removedAt.isNull(),
      row.state.eq("ready"),
    ),
  )
    .select("languages")
    .first();

  return listOf(site?.languages ?? null)[0];
}

async function reserveImport(actor: BrandActor) {
  const { organizationId } = actor;
  const identifier = `brand-tickets:${organizationId}`;

  return withTeamLocked(organizationId, async (tx) => {
    const language = await pageLanguage(tx, actor);

    if (!language) {
      return { status: "notFound" as const };
    }

    if (
      await tx.orm.public.Verification.where((row) =>
        and(row.expiresAt.gt(new Date()), row.identifier.eq(identifier)),
      ).first()
    ) {
      return { status: "limited" as const };
    }

    const { id: importId } = await tx.orm.public.Verification.create({
      expiresAt: new Date(Date.now() + READING_MINUTES * MS_PER_MINUTE),
      identifier,
      value: randomUUID(),
    });

    const problems = await tx.orm.public.BrandProblem.where({ language, organizationId })
      .orderBy([
        (row) => row.starterPosition.asc({ nulls: "last" }),
        (row) => row.ticketCount.desc(),
        (row) => row.id.asc(),
      ])
      .limit(MATCH_LIMIT)
      .select("id", "identityKey", "title")
      .all();

    return { importId, language, problems, status: "ready" as const };
  });
}

type Groups = Awaited<ReturnType<typeof groupBrandTickets>>["data"]["groups"];
type Known = { identityKey: string; title: string };

/** How many tickets ask about each problem. A new one that still names its customer isn't kept. */
function countProblems({
  groups,
  problems,
  tickets,
}: {
  groups: Groups;
  problems: Known[];
  tickets: Ticket[];
}) {
  const counts = new Map<string, { count: number; title: string }>();

  for (const { existing, tickets: places, title } of groups) {
    const known = existing === null ? null : problems[existing];
    const asked = places.flatMap((place) => tickets[place] ?? []);
    const identityKey = known?.identityKey ?? getProblemIdentityKey(title);

    const isPrivate =
      !known &&
      hasPersonalDetails({
        companyText: "",
        names: asked.flatMap((ticket) => ticket.names),
        personText: asked.map((ticket) => ticket.text).join("\n"),
        shared: [title],
      });

    if (identityKey && !isPrivate) {
      const before = counts.get(identityKey)?.count ?? 0;
      counts.set(identityKey, { count: before + asked.length, title: known?.title ?? title });
    }
  }

  return counts;
}

/**
 * Counts what customers ask from a help desk's export, before paying. The file is read here and
 * dropped: only problems in general words and their counts stay. A later file's counts replace the
 * earlier one's, since two exports usually share tickets. `read` of `total` is how many it looked at.
 */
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

  const { importId, language, problems } = admission;
  const { organizationId } = actor;

  const holdId = await holdBoundedCompanyWork({
    costMicros: IMPORT_MICROS,
    id: `tickets:${randomUUID()}`,
    organizationId,
  });

  const { data, provenance } = await groupBrandTickets({
    analytics: { contentScope: "personal", distinctId: actor.userId, ...(holdId && { holdId }) },
    existing: problems.map((problem) => problem.title),
    language,
    tickets: sample.tickets.map((ticket) => ticket.text),
  }).finally(() => holdId && settleHold(holdId));

  const counts = countProblems({ groups: data.groups, problems, tickets: sample.tickets });

  const imported = await withTeamLocked(organizationId, async (tx) => {
    if ((await pageLanguage(tx, actor)) !== language) {
      return { status: "notFound" as const };
    }

    await tx.orm.public.Verification.where({ id: importId }).updateAndCount({
      expiresAt: new Date(Date.now() + MS_PER_DAY),
    });

    await tx.orm.public.BrandProblem.where((row) =>
      and(row.language.eq(language), row.organizationId.eq(organizationId), row.ticketCount.gt(0)),
    ).updateAndCount({ ticketCount: 0 });

    const selected = await Promise.all(
      [...counts].map(([identityKey, { title, count }]) => {
        const key = { identityKey, language, organizationId };

        return tx.orm.public.BrandProblem.select("id", "identityKey", "title").upsert({
          conflictOn: ["organizationId", "language", "identityKey"],
          create: {
            ...key,
            ...toProvenanceData(provenance),
            answerable: false,
            summary: title,
            ticketCount: count,
            title,
          },
          update: { ticketCount: count },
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

  revalidateCacheTags([brandTeamTag(organizationId)]);
  return imported;
}
