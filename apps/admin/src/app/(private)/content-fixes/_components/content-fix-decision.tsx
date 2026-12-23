"use client";

import { useAdminActionState } from "@/lib/use-admin-action-state";
import { decideWithPasskey } from "@zoonk/review/decide-with-passkey";
import { ReviewBar } from "@zoonk/review/review-bar";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button, ButtonSkeleton } from "@zoonk/ui/components/button";
import { EnterButton, EnterLink, type EnterLinkHostProps } from "@zoonk/ui/components/enter-button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import {
  type ApprovalOutcome,
  type BatchRejectState,
  approveContentFixesAction,
  rejectContentFixAction,
  rejectContentFixBatchAction,
  resumeContentFixesAction,
  startContentFixApprovalAction,
} from "../_actions/content-fix-actions";
import { ADD_PASSKEY, ApproveWords } from "./approve-words";

type ApprovalNotice =
  | "cacheNotNotified"
  | "changed"
  | "expired"
  | "failed"
  | "finishFailed"
  | "needsPasskey"
  | "notSigned"
  | "refused";

const NOTICES: Record<ApprovalNotice, string> = {
  cacheNotNotified:
    "Applied, but Main wasn't told. It shows the old content until its cache expires, in about 15 minutes.",
  changed: "This changed since you opened the page, so nothing was approved. Check it again.",
  expired: "That took too long, so nothing changed. Approve again.",
  failed: "Couldn't approve. Check that the API is running, then try again.",
  finishFailed: "Couldn't finish applying. Check that the API is running, then try again.",
  needsPasskey: "You have no passkey yet. Add one, then approve.",
  notSigned: "Your passkey didn't confirm, so nothing changed. Approve again.",
  refused: "That passkey wasn't accepted, so nothing changed. Use one of your own passkeys.",
};

const REFUSALS = {
  approvalExpired: "expired",
  assertionInvalid: "refused",
  changed: "changed",
  failed: "failed",
  needsPasskey: "needsPasskey",
} as const satisfies Record<string, ApprovalNotice>;

function toNotice(
  outcome: ApprovalOutcome | { status: "changed" | "failed" | "needsPasskey" },
): ApprovalNotice | null {
  if (outcome.status === "decided") {
    return outcome.cacheNotified === false ? "cacheNotNotified" : null;
  }

  return REFUSALS[outcome.status];
}

type Selection = { batchId: string; fixIds: string[] };

/** Null when the page itself shows what happened: each fix applied, went stale or was decided. */
async function approve(selection: Selection): Promise<ApprovalNotice | null> {
  const result = await decideWithPasskey({
    decide: (assertion) => approveContentFixesAction({ assertion, batchId: selection.batchId }),
    start: () => startContentFixApprovalAction(selection),
  });

  return result === null || result === "notSigned" ? result : toNotice(result);
}

export const INITIAL_STATE = { error: null, submissionId: 0 };

/** Passkeys are added in Main's settings, another app, so a plain link. */
function SettingsLink({ children, ...props }: EnterLinkHostProps) {
  return <a {...props}>{children}</a>;
}

function RejectButton({ children, size }: { children: React.ReactNode; size: "sm" | "xl" }) {
  const status = useFormStatus();

  return (
    <Button busy={status.pending} size={size} type="submit" variant="outline">
      {children}
    </Button>
  );
}

/** One fix: in the bar on its own page (`xl`), or on its row of a batch (`sm`). */
export function RejectForm({ fixId, size = "xl" }: { fixId: string; size?: "sm" | "xl" }) {
  const [, formAction] = useAdminActionState({
    action: rejectContentFixAction,
    initialState: INITIAL_STATE,
  });

  return (
    <form action={formAction} className="contents">
      <input name="fixId" type="hidden" value={fixId} />
      <RejectButton size={size}>Reject</RejectButton>
    </form>
  );
}

function rejectedNotice(rejected: number): string {
  if (rejected === 0) {
    return "Nothing was left to reject.";
  }

  return rejected === 1 ? "Rejected 1 fix." : `Rejected ${String(rejected)} fixes.`;
}

/**
 * Rejects every fix of the batch still waiting for review; one that's approved, applied or stale
 * keeps where it stands. The count is a toast, since the bar leaves once nothing waits.
 */
function RejectBatchForm({ batchId, label }: { batchId: string; label: string }) {
  const [, formAction] = useAdminActionState({
    action: rejectContentFixBatchAction,
    initialState: { ...INITIAL_STATE, rejected: null },
    onSuccess: (next: BatchRejectState) => {
      if (next.rejected !== null) {
        showSuccessToast(rejectedNotice(next.rejected));
      }
    },
  });

  return (
    <form action={formAction} className="contents">
      <input name="batchId" type="hidden" value={batchId} />
      <RejectButton size="xl">{label}</RejectButton>
    </form>
  );
}

type Reject = { batchId: string; label: string } | { fixId: string };

/**
 * Rejects, then approves with a passkey (the way to add one, without a passkey). Approving applies
 * only the fixes the approver read here: the challenge their passkey signs is stored on exactly
 * `fixIds`, and it also finishes what they approved before. "Finish applying" finishes the
 * `finishing` fixes the viewer approved that didn't apply, with no passkey and nothing else decided.
 */
export function FixReviewBar({
  approveLabel,
  batchId,
  finishing = 0,
  fixIds,
  hasPasskey,
  reject,
  settingsUrl,
  waiting,
}: Selection & {
  approveLabel: string;
  finishing?: number;
  hasPasskey: boolean;
  reject?: Reject;
  settingsUrl: string;
  /** Why approving can't start yet, such as media still being made; approving shows, unavailable. */
  waiting?: React.ReactNode;
}) {
  const [lostPasskey, setLostPasskey] = useState(false);
  const needsPasskey = !hasPasskey || lostPasskey;

  const run = async () => {
    const notice = await approve({ batchId, fixIds });
    setLostPasskey(notice === "needsPasskey");
    return notice && NOTICES[notice];
  };

  const finish = async () => {
    const notice = toNotice(await resumeContentFixesAction(batchId));
    return notice && NOTICES[notice === "failed" ? "finishFailed" : notice];
  };

  return (
    <ReviewBar
      approve={
        waiting || fixIds.length > 0
          ? { label: <ApproveWords approveLabel={approveLabel} shown={approveLabel} />, run }
          : undefined
      }
      failed={NOTICES.failed}
      finish={finishing > 0 ? { label: "Finish applying", run: finish } : undefined}
      instead={
        needsPasskey && !waiting ? (
          <EnterLink href={settingsUrl} link={SettingsLink} size="xl">
            <ApproveWords approveLabel={approveLabel} shown={ADD_PASSKEY} />
          </EnterLink>
        ) : undefined
      }
      isStacked={reject && "label" in reject}
      reject={
        reject &&
        ("label" in reject ? <RejectBatchForm {...reject} /> : <RejectForm fixId={reject.fixId} />)
      }
      waiting={waiting}
    />
  );
}

/**
 * Holds the bar's room while the page streams. A batch's bar rejects only when two or more fixes
 * wait, and most batches hold one, so its skeleton holds only the approve control.
 */
export function ReviewBarSkeleton({ batch = false }: { batch?: boolean }) {
  const approveLabel = batch ? "Approve all with passkey" : "Approve with passkey";

  return (
    <BottomBar aria-hidden="true">
      <BottomBarActions>
        {batch ? null : (
          <ButtonSkeleton size="xl" variant="outline">
            Reject
          </ButtonSkeleton>
        )}
        {/* The approve control itself, busy until the page knows which words it shows. */}
        <EnterButton busy className="max-lg:grow" size="xl" tabIndex={-1} type="button">
          <ApproveWords approveLabel={approveLabel} shown={approveLabel} />
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}
