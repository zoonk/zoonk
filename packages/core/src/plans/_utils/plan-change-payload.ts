import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { deepenCardSchema } from "../deepen-card-contract";
import {
  type PathEffect,
  audienceMoveSchema,
  pathEffectSchema,
} from "../path/path-effect-contract";
import { anyPlanOperationSchema } from "../plan-contract";

const PLAN_CHANGE_KINDS = [
  "coverageChanged",
  "edited",
  "estimateUpdated",
  "missedDays",
  "mockReordered",
  "noticeChanged",
  "relearn",
  "resumed",
  "testedOut",
] as const;

export type PlanChangeKind = (typeof PLAN_CHANGE_KINDS)[number];

export const UNDOABLE_KINDS: ReadonlySet<string> = new Set<PlanChangeKind>([
  "edited",
  "relearn",
  "testedOut",
]);

export function isUndoableChange(change: {
  kind: string;
  payload?: unknown;
  status: string;
}): boolean {
  return (
    UNDOABLE_KINDS.has(change.kind) &&
    change.status === "applied" &&
    (change.kind !== "relearn" || canUndoRelearning(change.payload))
  );
}

function canUndoRelearning(value: unknown): boolean {
  const payload = parsePlanChangePayload(value);
  return Boolean(payload.livingPlanDay ?? payload.pathEffect);
}

export type PlanChangeSource = string;

// Old content changes still supply lesson counts and topic names.
const storedPlanEffectSchema = z.object({
  audience: audienceMoveSchema.optional(),
  lessonsAdded: z.int(),
  lessonsRemoved: z.int(),
  topicsAdded: z.array(z.object({ topics: z.array(z.string()) })).optional(),
  topicsLeftOut: z.array(z.object({ topics: z.array(z.string()) })).optional(),
});

const planChangePayloadSchema = z.object({
  audienceDay: z.iso.date().optional(),
  audienceEvidence: z.string().optional(),
  deepen: deepenCardSchema.optional(),
  effect: storedPlanEffectSchema.nullable().default(null),
  fromProposal: z.boolean().default(false),
  lessonHoldKey: z.string().optional(),
  lessonsSkipped: z.int().min(0).nullable().default(null),
  lineSkillIds: z.array(uuidSchema()).optional(),
  livingPlanDay: z.iso.date().optional(),
  noticeId: z.string().nullable().default(null),
  officialDate: z
    .object({ date: z.iso.date(), source: z.string().nullable() })
    .nullable()
    .default(null),
  operations: z.array(anyPlanOperationSchema).default([]),
  pathEffect: pathEffectSchema.optional(),
  planItemIds: z.array(z.string()).default([]),
  recheckedSkillIds: z.array(z.string()).default([]),
  /** The product release a "What's new" offer is for, so a plan gets one offer per release. */
  releaseId: z.string().nullable().default(null),
  replannedSince: z.literal(true).optional(),
  seenAt: z.iso.datetime().nullable().default(null),
  source: z.string().default("system"),
  startedPastSkillIds: z.array(uuidSchema()).optional(),
  /** The test's own reschedule is part of its undo, unlike a refresh that lands new lessons. */
  testOutRescheduled: z.literal(true).optional(),
  testReceipt: z.string().optional(),
  undoneAt: z.iso.datetime().optional(),
  versionAfter: z.int().nullable().default(null),
});

export type PlanChangePayload = z.infer<typeof planChangePayloadSchema>;

const jsonPayloadSchema = z.record(z.string(), z.json());

export type StoredPlanChangePayload = z.infer<typeof jsonPayloadSchema>;

export function parsePlanChangePayload(value: unknown): PlanChangePayload {
  const parsed = planChangePayloadSchema.safeParse(value);
  return parsed.success ? parsed.data : planChangePayloadSchema.parse({});
}

export function toPlanChangePayload(payload: Partial<PlanChangePayload>): StoredPlanChangePayload {
  return jsonPayloadSchema.parse(planChangePayloadSchema.parse(payload));
}

/** What a change does, from the path's own effect or from the one a change saved before the path. */
export function readChangeEffect({
  effect,
  pathEffect,
}: Pick<PlanChangePayload, "effect" | "pathEffect">): PathEffect | null {
  if (pathEffect || !effect) {
    return pathEffect ?? null;
  }

  return {
    ...(effect.audience && { audience: effect.audience }),
    lessonsAdded: effect.lessonsAdded,
    lessonsRemoved: effect.lessonsRemoved,
    topics: [
      ...new Set([
        ...(effect.topicsAdded ?? []).flatMap(({ topics }) => topics),
        ...(effect.topicsLeftOut ?? []).flatMap(({ topics }) => topics),
      ]),
    ],
  };
}
