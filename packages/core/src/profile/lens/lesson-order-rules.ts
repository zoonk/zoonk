import { type GoalLens } from "@zoonk/db";
import { type LessonOrder } from "@zoonk/db/enums";
import {
  DEFAULT_LESSON_ORDER,
  type LessonOrderView,
  type OrderEvidence,
  orderEvidenceSchema,
} from "./lens-contract";

const EVIDENCE_WINDOW = 4;
const OVERRIDES_TO_FLIP = 3;

export type LessonOrderRow = Pick<
  GoalLens,
  "order" | "orderEvidence" | "orderSayingId" | "orderSetBy"
>;

const DEFAULT_ORDER: LessonOrderView = {
  basis: { kind: "default" },
  setBy: null,
  value: DEFAULT_LESSON_ORDER,
};

/** Memory off suspends what the app inferred, while the learner's own picks and sayings hold. */
export function resolveLessonOrder({
  memoryEnabled,
  row,
  sayingText,
}: {
  memoryEnabled: boolean;
  row: LessonOrderRow | null;
  sayingText: string | null;
}): LessonOrderView {
  if (!row?.order || !row.orderSetBy) {
    return DEFAULT_ORDER;
  }

  if (row.orderSetBy === "app") {
    return memoryEnabled
      ? { basis: { kind: "evidence" }, setBy: "app", value: row.order }
      : DEFAULT_ORDER;
  }

  return {
    basis:
      row.orderSayingId && sayingText !== null
        ? { kind: "saying", sayingId: row.orderSayingId, text: sayingText }
        : { kind: "pick" },
    setBy: "learner",
    value: row.order,
  };
}

export function readOrderEvidence(row: Pick<GoalLens, "orderEvidence"> | null): OrderEvidence {
  return orderEvidenceSchema.safeParse(row?.orderEvidence ?? []).data ?? [];
}

export function decideOrderAfterLesson({
  current,
  evidence,
  memoryEnabled,
  override,
  runId,
}: {
  current: LessonOrderView;
  evidence: OrderEvidence;
  memoryEnabled: boolean;
  /** The order the learner switched to before answering the first acting screen and kept. */
  override: LessonOrder | null;
  runId: string;
}): { evidence: OrderEvidence; flipTo: LessonOrder | null } | null {
  if (
    !memoryEnabled ||
    current.setBy === "learner" ||
    evidence.some((item) => item.runId === runId)
  ) {
    return null;
  }

  const counted = override === current.value ? null : override;
  const recent = [...evidence, { override: counted, runId }].slice(-EVIDENCE_WINDOW);
  const toward = recent.filter((item) => item.override === counted).length;

  if (counted && toward >= OVERRIDES_TO_FLIP) {
    return { evidence: [], flipTo: counted };
  }

  return { evidence: recent, flipTo: null };
}

type OrderFields = Pick<
  GoalLens,
  "order" | "orderNoticeOwedAt" | "orderSayingId" | "orderSetAt" | "orderSetBy"
> & { orderEvidence: OrderEvidence };

export const CLEARED_SAYING_ORDER: OrderFields = {
  order: null,
  orderEvidence: [],
  orderNoticeOwedAt: null,
  orderSayingId: null,
  orderSetAt: null,
  orderSetBy: null,
};

/**
 * A saying about order is the learner's own pick, so it locks the order, unless they picked
 * otherwise after writing it. Removing that saying gives the goal back the default.
 */
export function decideOrderFromSayings({
  now,
  orderEntry,
  row,
}: {
  now: Date;
  orderEntry: { saying: { id: string; updatedAt: Date }; value: LessonOrder } | null;
  row: Pick<GoalLens, "order" | "orderSayingId" | "orderSetAt" | "orderSetBy"> | null;
}): OrderFields | null {
  if (!orderEntry) {
    return row?.orderSayingId ? CLEARED_SAYING_ORDER : null;
  }

  const { saying, value } = orderEntry;
  const keeps = row?.orderSayingId === saying.id;

  if (keeps && row?.order === value) {
    return null;
  }

  const pickedAfter =
    row?.orderSetBy === "learner" &&
    !row.orderSayingId &&
    row.orderSetAt &&
    saying.updatedAt <= row.orderSetAt;

  return pickedAfter
    ? null
    : {
        ...CLEARED_SAYING_ORDER,
        order: value,
        orderSayingId: saying.id,
        orderSetAt: now,
        orderSetBy: "learner",
      };
}
