import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import { sendWorkEmailCode } from "@zoonk/auth/brand-claim-emails";
import { type TransactionClient, db, foundRow, matching, tables } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { countOnceToday } from "../../brands/_utils/daily-count";
import { digest } from "../../brands/pages/claim-code";
import { eligibleAddress } from "../../brands/pages/company-email";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { siteTag } from "../../cache/tags";
import { getSession } from "../../users/get-session";
import { isOpenCompany } from "../_utils/experience";
import { ROLE_COMPANY } from "../_utils/page-rows";
import { loadOwnPage } from "../profile/_utils/own-page";
import { type OwnPageRefusal } from "../profile/get-own-page";
import { type OwnPageWriteResult } from "../profile/write-result";
import { expirePage, owePageNotice } from "../publish/page-notice";
import { WORK_CODE_LENGTH, type WorkEmailProofInput } from "./contract";

const CODE_TTL_MS = 10 * MS_PER_MINUTE;
const REPLY_BYTES = 16;

/** Typed wrong this often, a code is spent. */
const TRIES = 3;

/** Codes one person asks for in a day, and codes one address gets, whoever asks. */
const MAX_CODES_ASKED = 10;
const MAX_CODES_RECEIVED = 5;

export type WorkEmailCodeResult =
  | OwnPageRefusal
  | { expiresAt: Date; id: string; status: "sent" }
  /** Not a person's own at the company's domain. */
  | { status: "address" }
  /** Too many codes today. */
  | { status: "mailLimited" }
  | { status: "notFound" };

type Proof = { email: string; roleId: string; userId: string };

/** The job, while its company runs its page and proved the domain an address has to be on. */
async function findProvableJob(
  client: TransactionClient,
  { roleId, userId }: Omit<Proof, "email">,
) {
  const role = await client.query.profileRoles.findFirst({
    columns: { emailProvedAt: true, organizationId: true },
    where: { id: roleId, kind: "work", userId },
    with: { organization: ROLE_COMPANY },
  });

  const company = role?.organization ?? null;

  if (!role || !isOpenCompany(company) || !company.domain) {
    return null;
  }

  return { company: { ...company, domain: company.domain }, isProved: role.emailProvedAt !== null };
}

type Job = NonNullable<Awaited<ReturnType<typeof findProvableJob>>>;

/** A code proves one address at one company for one person. */
function toIdentifier({ email, job, userId }: { email: string; job: Job; userId: string }) {
  return `work-email:${userId}:${digest(JSON.stringify([job.company.id, job.company.domain, email]))}`;
}

function newCode(): string {
  return String(randomInt(10 ** WORK_CODE_LENGTH)).padStart(WORK_CODE_LENGTH, "0");
}

async function getOwner() {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" as const };
  }

  return session.user.isAnonymous
    ? { status: "accountNeeded" as const }
    : { status: "ready" as const, userId: session.user.id };
}

export async function requestWorkEmailCode({
  email: typed,
  roleId,
}: {
  email: string;
  roleId: string;
}): Promise<WorkEmailCodeResult> {
  const owner = await getOwner();

  if (owner.status !== "ready") {
    return owner;
  }

  const { userId } = owner;
  const email = typed.trim().toLowerCase();
  const code = newCode();

  const saved = await db.transaction(async (tx) => {
    await lockLearner(tx, { userId });
    const job = await findProvableJob(tx, { roleId, userId });

    if (!job) {
      return { status: "notFound" as const };
    }

    if (!eligibleAddress({ domain: job.company.domain, email })) {
      return { status: "address" as const };
    }

    const canAsk =
      (await countOnceToday(tx, { key: `work-code-by:${userId}`, limit: MAX_CODES_ASKED })) &&
      (await countOnceToday(tx, {
        key: `work-code-to:${digest(email)}`,
        limit: MAX_CODES_RECEIVED,
      }));

    if (!canAsk) {
      return { status: "mailLimited" as const };
    }

    const identifier = toIdentifier({ email, job, userId });
    const expiresAt = new Date(Date.now() + CODE_TTL_MS);
    await tx.delete(tables.verifications).where(matching.verifications({ identifier }));

    const { id } = foundRow(
      await tx
        .insert(tables.verifications)
        .values({ expiresAt, identifier, value: digest(identifier + code) })
        .returning({ id: tables.verifications.id }),
    );

    return { company: job.company.name, expiresAt, id, status: "sent" as const };
  });

  if (saved.status !== "sent") {
    return saved;
  }

  const { company, expiresAt, id } = saved;

  await sendWorkEmailCode({
    code,
    company,
    replyTo: `work-${randomBytes(REPLY_BYTES).toString("hex")}@zoonk.com`,
    to: email,
  });

  return { expiresAt, id, status: "sent" };
}

type Verdict =
  | { organizationId: string; status: "proved" }
  | { status: "expired" | "notFound" | "wrong" };

async function checkCode(
  tx: TransactionClient,
  { code, email, id, roleId, userId }: Proof & { code: string; id: string },
): Promise<Verdict> {
  const job = await findProvableJob(tx, { roleId, userId });

  if (!job) {
    return { status: "notFound" };
  }

  const identifier = toIdentifier({ email, job, userId });

  const saved = await tx.query.verifications.findFirst({
    where: { expiresAt: { gt: new Date() }, id, identifier },
  });

  const canTry = saved && (await countOnceToday(tx, { key: `work-code-try:${id}`, limit: TRIES }));

  if (!canTry) {
    return { status: "expired" };
  }

  if (saved.value !== digest(identifier + code)) {
    return { status: "wrong" };
  }

  await tx.delete(tables.verifications).where(matching.verifications({ id }));
  return { organizationId: job.company.id, status: "proved" };
}

export type WorkEmailProofResult = OwnPageWriteResult | { status: "expired" } | { status: "wrong" };

/** One address proves the person works there, so it stands for every job they hold at that company. */
export async function proveWorkEmail({
  code,
  email: typed,
  id,
  roleId,
}: WorkEmailProofInput & { roleId: string }): Promise<WorkEmailProofResult> {
  const owner = await getOwner();

  if (owner.status !== "ready") {
    return owner;
  }

  const { userId } = owner;
  const email = typed.trim().toLowerCase();

  const result = await db.transaction(async (tx) => {
    await lockLearner(tx, { userId });
    const verdict = await checkCode(tx, { code, email, id, roleId, userId });

    if (verdict.status !== "proved") {
      return verdict;
    }

    await tx
      .update(tables.profileRoles)
      .set({ emailProvedAt: new Date() })
      .where(
        matching.profileRoles({
          emailProvedAt: { isNull: true },
          kind: "work",
          organizationId: verdict.organizationId,
          userId,
        }),
      );

    await owePageNotice(tx, { userId });
    return verdict;
  });

  if (result.status !== "proved") {
    return result;
  }

  revalidateCourseContent([siteTag(result.organizationId)]);
  await expirePage({ userId });

  return {
    change: { changed: true, id: roleId, page: await loadOwnPage(userId) },
    status: "saved",
  };
}
