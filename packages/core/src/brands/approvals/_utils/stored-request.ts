import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { isUuid } from "@zoonk/utils/uuid";
import { io } from "next/cache";
import { z } from "zod";
import { type BrandActor } from "../../_utils/brand-actor";
import {
  APPROVED_ACTIONS,
  type ApprovedActionKind,
  type BrandActionReview,
} from "../brand-actions";
import { type BrandActionRefusal, type BrandActionResult } from "../define-brand-action";

const approvedActionSchema = z.object({
  input: z.unknown(),
  kind: z.custom<ApprovedActionKind>(
    (kind) => typeof kind === "string" && Object.hasOwn(APPROVED_ACTIONS, kind),
  ),
});

const requestSchema = z.object({
  action: approvedActionSchema,
  /** The tool that prepared it; absent for a person's own press. */
  clientId: z.string().optional(),
  organizationId: z.string(),
  returnTo: z.string().optional(),
  status: z.enum(["waiting", "running", "done"]),
  userId: z.string(),
});

type StoredRequest = z.infer<typeof requestSchema>;

export function requestIdentifier(requestId: string): string {
  return `brand-action:${requestId}`;
}

type BoundAction = {
  input: unknown;
  read: (
    actor: BrandActor,
  ) => Promise<BrandActionRefusal | { details: BrandActionReview["details"]; status: "ready" }>;
  run: (actor: BrandActor) => Promise<BrandActionResult>;
};

export function bindApprovedAction(action: StoredRequest["action"]): BoundAction | null {
  return APPROVED_ACTIONS[action.kind].bind(action.input);
}

export async function readRequest(requestId: string) {
  if (!isUuid(requestId)) {
    return null;
  }

  await io();

  const row = await db.query.verifications.findFirst({
    where: { expiresAt: { gt: new Date() }, identifier: requestIdentifier(requestId) },
  });

  // One an earlier release kept can name an action that no longer waits for a passkey.
  const { data: request } = requestSchema.safeParse(row && JSON.parse(row.value));
  return row && request ? { request, row } : null;
}

/** Moves a request on only from exactly what was read, so one approval of it runs once. */
export async function moveRequest(
  { request, row }: NonNullable<Awaited<ReturnType<typeof readRequest>>>,
  next: Pick<StoredRequest, "returnTo" | "status">,
) {
  const value = JSON.stringify({ ...request, ...next });

  const count =
    (
      await db
        .update(tables.verifications)
        .set({ value })
        .where(matching.verifications({ id: row.id, value: row.value }))
    ).rowCount ?? 0;

  return count === 1 ? { request: { ...request, ...next }, row: { ...row, value } } : null;
}

/** An action that fails goes back to waiting, so the person can approve it again. */
export async function runClaimed<Result>(
  claimed: NonNullable<Awaited<ReturnType<typeof readRequest>>>,
  run: () => Promise<Result>,
): Promise<Result> {
  const { data, error } = await safeAsync(async () => ({ result: await run() }));

  if (error || !data) {
    await moveRequest(claimed, { status: "waiting" });
    throw error;
  }

  return data.result;
}
