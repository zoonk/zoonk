import "server-only";
import { randomUUID } from "node:crypto";
import { groupBrandTickets } from "@zoonk/ai/tasks/brands/group-brand-tickets";
import { type TransactionClient, asc, desc, eq, foundRow, sql, tables } from "@zoonk/db";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { getProblemIdentityKey } from "../../library/identity/kinds/problem-identity";
import { type BrandActor, getBrandActor } from "../_utils/brand-actor";
import { countOnceToday } from "../_utils/daily-count";
import { holdBoundedCompanyWork } from "../billing/hold-company-work";
import { settleHold } from "../billing/holds";
import { FOR_OUR_MODELS } from "../problems/_utils/for-our-models";
import { hasPersonalDetails } from "../problems/_utils/personal-details";
import { withTeamLocked } from "../team/lock-team";
import { type Ticket, ticketSubjects, typedQuestions } from "./ticket-subjects";

const IMPORT_MICROS = 20_000;

const MATCH_LIMIT = 100;
/** One that broke can be tried again after this long, and a file that worked the next day. */
const READING_MINUTES = 2;
/** Far more than anyone types for real. */
const MAX_DAILY_TYPED = 10;

/** A help desk's export, or questions someone typed, one on each line. */
type Asked = { csv: string } | { questions: string };

async function pageLanguage(tx: TransactionClient, { organizationId, userId }: BrandActor) {
  const site = await tx.query.brandSites.findFirst({
    columns: { languages: true },
    where: {
      claimedAt: { isNotNull: true },
      organization: { members: { role: { in: ["admin", "owner"] }, userId } },
      organizationId,
      removedAt: { isNull: true },
      state: { in: ["draft", "found", "ready"] },
    },
  });

  return site?.languages[0];
}

async function reserveImport(actor: BrandActor, isTyped: boolean) {
  const { organizationId } = actor;
  // Typed questions add to what's counted, so a file sent the same day doesn't stop them.
  const identifier = `brand-${isTyped ? "questions-read" : "tickets"}:${organizationId}`;

  return withTeamLocked(organizationId, async (tx) => {
    const language = await pageLanguage(tx, actor);

    if (!language) {
      return { status: "notFound" as const };
    }

    const isTaken = await tx.query.verifications.findFirst({
      where: { expiresAt: { gt: new Date() }, identifier },
    });

    const isLimited =
      isTaken ||
      (isTyped &&
        !(await countOnceToday(tx, {
          key: `brand-questions:${organizationId}`,
          limit: MAX_DAILY_TYPED,
        })));

    if (isLimited) {
      return { status: "limited" as const };
    }

    const { id: importId } = foundRow(
      await tx
        .insert(tables.verifications)
        .values({
          expiresAt: new Date(Date.now() + READING_MINUTES * MS_PER_MINUTE),
          identifier,
          value: randomUUID(),
        })
        .returning(),
    );

    const problems = await tx.query.brandProblems.findMany({
      columns: { id: true, identityKey: true, title: true },
      limit: MATCH_LIMIT,
      orderBy: (row) => [desc(row.ticketCount), asc(row.id)],
      where: { ...FOR_OUR_MODELS, language, organizationId },
    });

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
 * Counts what customers ask, before paying. What's sent is read here and dropped: only problems in
 * general words and their counts stay. A later file's counts replace the earlier one's, since two
 * exports usually share tickets, unless there's nothing in it. Typed questions add to them and stay.
 * `read` of `total` is how many it looked at.
 */
export async function importBrandTickets({
  organizationId: id,
  ...asked
}: Asked & { organizationId?: string }) {
  const actor = await getBrandActor({ organizationId: id, role: "admin" });

  if (actor.status !== "ready") {
    return actor;
  }

  const isTyped = "questions" in asked;
  const sample = isTyped ? typedQuestions(asked.questions) : ticketSubjects(asked.csv);

  if (!sample) {
    return { status: "invalid" as const };
  }

  const admission = await reserveImport(actor, isTyped);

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

    await tx
      .update(tables.verifications)
      .set({ expiresAt: new Date(Date.now() + (isTyped ? 0 : MS_PER_DAY)) })
      .where(eq(tables.verifications.id, importId));

    if (!isTyped && counts.size > 0) {
      await tx.execute(sql`
        UPDATE brand_problems SET ticket_count = typed_count
        WHERE organization_id = ${organizationId}::uuid AND language = ${language}
          AND ticket_count > typed_count
      `);
    }

    const selected = await Promise.all(
      [...counts].map(([identityKey, { title, count }]) => {
        const key = { identityKey, language, organizationId };

        return tx
          .insert(tables.brandProblems)
          .values({
            ...key,
            ...toProvenanceData(provenance),
            answerable: false,
            summary: title,
            ticketCount: count,
            title,
            typedCount: isTyped ? count : 0,
          })
          .onConflictDoUpdate({
            set: {
              ticketCount: sql`${tables.brandProblems.ticketCount} + ${count}`,
              ...(isTyped && { typedCount: sql`${tables.brandProblems.typedCount} + ${count}` }),
            },
            target: [
              tables.brandProblems.organizationId,
              tables.brandProblems.language,
              tables.brandProblems.identityKey,
            ],
          })
          .returning({
            id: tables.brandProblems.id,
            identityKey: tables.brandProblems.identityKey,
            title: tables.brandProblems.title,
          })
          .then(foundRow);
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
