import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { db, matching, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { normalizeString } from "@zoonk/utils/string";
import { askApi } from "../follow-ups/ask-api";
import { type StaffSessionRefusal, getStaffSessionUser } from "../staff/_utils/staff-session";
import { approveStaffWrite } from "../staff/staff-write-approval";
import { type StaffWriteHold } from "../staff/staff-write-hold";
import { type RequestedPage } from "./_utils/page-course";
import { bringsNewNotice, findRequestedPage } from "./find-requested-page";
import { getLatestLostStart } from "./lost-page-run";
import { type PageRequestInput, pageRequestInputSchema } from "./page-request-contract";
import { failPageRequest } from "./page-request-runs";

export type PageRequestResult =
  | StaffSessionRefusal
  | StaffWriteHold
  | { page: RequestedPage; status: "exists" }
  | { status: "invalid" | "making" | "notStarted" };

/** Null when the same page is already being made. */
async function owePage({
  input: { country, kind, language, name, noticeUrl },
  requestedById,
}: {
  input: PageRequestInput;
  requestedById: string;
}): Promise<string | null> {
  const now = new Date();

  const asked = {
    name,
    noticeUrl,
    owedAt: now,
    requestedById,
    runId: null,
    state: "making" as const,
  };

  const [request] = await db
    .insert(tables.pageRequests)
    .values({ ...asked, country, kind, language, normalizedName: normalizeString(name) })
    .onConflictDoUpdate({
      set: { ...asked, ...(noticeUrl === null && { noticeUrl: tables.pageRequests.noticeUrl }) },
      setWhere: matching.pageRequests({
        OR: [{ state: { ne: "making" } }, { owedAt: { lt: getLatestLostStart(now) } }],
      }),
      target: [
        tables.pageRequests.kind,
        tables.pageRequests.language,
        tables.pageRequests.country,
        tables.pageRequests.normalizedName,
      ],
    })
    .returning({ id: tables.pageRequests.id });

  return request?.id ?? null;
}

/**
 * Makes the page of a course or an exam nobody has asked to learn yet. One that exists comes back
 * at once, with no passkey and nothing spent; `finish` writes what an existing one is missing.
 */
export async function requestPage({
  approval,
  finish = false,
  input,
}: {
  approval?: PasskeyAssertion;
  finish?: boolean;
  input: unknown;
}): Promise<PageRequestResult> {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const parsed = pageRequestInputSchema.safeParse(input);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const page = await findRequestedPage(parsed.data);

  if (
    page &&
    (page.missing === null || !finish) &&
    !(await bringsNewNotice({ input: parsed.data, page }))
  ) {
    return { page, status: "exists" };
  }

  const { kind: pageKind, ...asked } = parsed.data;

  const gate = await approveStaffWrite({
    approval,
    write: { ...asked, kind: "makePage", pageKind },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  const requestId = await owePage({ input: parsed.data, requestedById: gate.userId });

  if (!requestId) {
    return { status: "making" };
  }

  const started = await safeAsync(() => askApi({ input: { requestId }, path: "page-requests" }));

  if (started.error) {
    reportFailure("Starting a requested page failed", { error: started.error });
    await failPageRequest(requestId);
    return { status: "notStarted" };
  }

  return { status: "making" };
}
