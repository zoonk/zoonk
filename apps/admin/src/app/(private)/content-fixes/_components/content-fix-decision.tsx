"use client";

import { useAdminActionState } from "@/lib/use-admin-action-state";
import { signWithPasskey } from "@zoonk/auth/passkeys/passkey-browser";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button, ButtonSkeleton } from "@zoonk/ui/components/button";
import { EnterButton, EnterLink, type EnterLinkHostProps } from "@zoonk/ui/components/enter-button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { LEFT, untilNavigation } from "@zoonk/ui/lib/page-visit";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { useActionState, useState } from "react";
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

function toNotice(outcome: ApprovalOutcome): ApprovalNotice | null {
  if (outcome.status === "decided") {
    return outcome.cacheNotified === false ? "cacheNotNotified" : null;
  }

  if (outcome.status === "approvalExpired") {
    return "expired";
  }

  return outcome.status === "assertionInvalid" ? "refused" : "failed";
}

type Selection = { batchId: string; fixIds: string[] };

/** Null when the page itself shows what happened: each fix applied, went stale or was decided. */
async function approve(selection: Selection): Promise<ApprovalNotice | null> {
  const started = await untilNavigation(startContentFixApprovalAction(selection));

  if (started === LEFT) {
    return null;
  }

  if (started.status !== "ready") {
    return started.status;
  }

  const assertion = await untilNavigation(signWithPasskey(started.options));

  if (assertion === LEFT) {
    return null;
  }

  if (!assertion) {
    return "notSigned";
  }

  return toNotice(await approveContentFixesAction({ assertion, batchId: selection.batchId }));
}

export const INITIAL_STATE = { error: null, submissionId: 0 };

/** Passkeys are added in Main's settings, another app, so a plain link. */
function SettingsLink({ children, ...props }: EnterLinkHostProps) {
  return <a {...props}>{children}</a>;
}

/**
 * A phone's bar grows only its main action, which sits in a `<form className="contents">` here,
 * out of the bar's reach: these buttons fill their line themselves, and a secondary does when it
 * shares a line the main action left (`sharedLine`).
 */
const FILL_LINE_CLASS = "max-lg:grow";

function RejectButton({
  children,
  className,
  size,
}: {
  children: React.ReactNode;
  className?: string;
  size: "sm" | "xl";
}) {
  const status = useFormStatus();

  return (
    <Button busy={status.pending} className={className} size={size} type="submit" variant="outline">
      {children}
    </Button>
  );
}

/** One fix: in the bar on its own page (`xl`), or on its row of a batch (`sm`). */
export function RejectForm({
  className,
  fixId,
  size = "xl",
}: {
  className?: string;
  fixId: string;
  size?: "sm" | "xl";
}) {
  const [, formAction] = useAdminActionState({
    action: rejectContentFixAction,
    initialState: INITIAL_STATE,
  });

  return (
    <form action={formAction} className="contents">
      <input name="fixId" type="hidden" value={fixId} />
      <RejectButton className={className} size={size}>
        Reject
      </RejectButton>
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
function RejectBatchForm({
  batchId,
  className,
  label,
}: {
  batchId: string;
  className?: string;
  label: string;
}) {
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
      <RejectButton className={className} size="xl">
        {label}
      </RejectButton>
    </form>
  );
}

type Reject = { batchId: string; label: string } | { fixId: string };

/**
 * A batch's labels are long ("Approve all 3 with passkey"), so on a phone its approval takes a
 * line of its own and the other actions share the one above it, as do Finish applying and Reject
 * beside an approval. A single fix's Reject and approval fit one line.
 */
function phoneLines({
  finishing,
  fixIds,
  reject,
}: {
  finishing: number;
  fixIds: readonly string[];
  reject?: Reject;
}) {
  const stacked = (reject && "label" in reject) || (finishing > 0 && fixIds.length > 0);

  return {
    approveClass: cn(FILL_LINE_CLASS, stacked && "max-lg:basis-full"),
    sharedLine: stacked ? FILL_LINE_CLASS : undefined,
  };
}

/** The bar's one line: a failure first, then why approving waits. */
function barNote({
  notice,
  waiting,
}: {
  notice: keyof typeof NOTICES | null;
  waiting?: React.ReactNode;
}): React.ReactNode {
  if (notice) {
    return (
      <p className="text-destructive-text" role="alert">
        {NOTICES[notice]}
      </p>
    );
  }

  return waiting;
}

/**
 * The page's one decision, in the shared bottom bar: reject, then approve with a passkey (the way
 * to add one, without a passkey). Approving applies only the fixes the approver read here: the
 * challenge their passkey signs is stored on exactly `fixIds`, and it also finishes what they
 * approved before. "Finish applying" finishes the `finishing` fixes the viewer approved that didn't
 * apply, such as after a crash, with no passkey and nothing else decided: the bar's other action
 * beside an approval, its main action when nothing is left to approve. What an action couldn't do
 * shows in the bar's note.
 */
export function ReviewBar({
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
  // The note speaks for the action pressed last, so an older one's message never hides it.
  const [lastAction, setLastAction] = useState<"approve" | "finish">("approve");

  const [approveNotice, approveAction, isApproving] = useActionState(async () => {
    setLastAction("approve");
    const { data, error } = await safeAsync(() => untilNavigation(approve({ batchId, fixIds })));

    if (data === LEFT) {
      return null;
    }

    return error ? "failed" : data;
  }, null);

  const [finishNotice, finishAction, isFinishing] = useActionState(async () => {
    setLastAction("finish");

    const { data, error } = await safeAsync(() =>
      untilNavigation(resumeContentFixesAction(batchId)),
    );

    if (data === LEFT) {
      return null;
    }

    const notice = error || !data ? "failed" : toNotice(data);
    return notice === "failed" ? "finishFailed" : notice;
  }, null);

  const notice = lastAction === "finish" ? finishNotice : approveNotice;
  const needsPasskey = !hasPasskey || approveNotice === "needsPasskey";
  const { approveClass, sharedLine } = phoneLines({ finishing, fixIds, reject });

  return (
    <BottomBar note={barNote({ notice, waiting })}>
      <BottomBarActions>
        {reject && "fixId" in reject && <RejectForm className={sharedLine} fixId={reject.fixId} />}
        {reject && "label" in reject && (
          <RejectBatchForm batchId={reject.batchId} className={sharedLine} label={reject.label} />
        )}

        {finishing > 0 && fixIds.length > 0 && (
          <form action={finishAction} className="contents">
            <Button
              busy={isFinishing}
              className={sharedLine}
              size="xl"
              type="submit"
              variant="outline"
            >
              Finish applying
            </Button>
          </form>
        )}

        {waiting ? (
          <EnterButton className={approveClass} disabled enter="off" size="xl" type="button">
            <ApproveWords approveLabel={approveLabel} shown={approveLabel} />
          </EnterButton>
        ) : null}

        {!waiting && fixIds.length > 0 && needsPasskey && (
          <EnterLink className={approveClass} href={settingsUrl} link={SettingsLink} size="xl">
            <ApproveWords approveLabel={approveLabel} shown={ADD_PASSKEY} />
          </EnterLink>
        )}

        {!waiting && fixIds.length > 0 && !needsPasskey && (
          <form action={approveAction} className="contents">
            <EnterButton busy={isApproving} className={approveClass} size="xl" type="submit">
              <ApproveWords approveLabel={approveLabel} shown={approveLabel} />
            </EnterButton>
          </form>
        )}

        {finishing > 0 && fixIds.length === 0 && (
          <form action={finishAction} className="contents">
            <EnterButton busy={isFinishing} className={FILL_LINE_CLASS} size="xl" type="submit">
              Finish applying
            </EnterButton>
          </form>
        )}
      </BottomBarActions>
    </BottomBar>
  );
}

/**
 * Holds the bar's room while the page streams. A batch's bar rejects only when two or more fixes
 * wait, and most batches hold one, so its skeleton holds only the approve control.
 */
export function ReviewBarSkeleton({ batch = false }: { batch?: boolean }) {
  const approveLabel = batch ? "Approve all with passkey" : "Approve with passkey";

  const { approveClass, sharedLine } = phoneLines({ finishing: 0, fixIds: [], reject: undefined });

  return (
    <BottomBar aria-hidden="true">
      <BottomBarActions>
        {batch ? null : (
          <ButtonSkeleton className={sharedLine} size="xl" variant="outline">
            Reject
          </ButtonSkeleton>
        )}
        {/* The approve control itself, busy until the page knows which words it shows. */}
        <EnterButton busy className={approveClass} size="xl" tabIndex={-1} type="button">
          <ApproveWords approveLabel={approveLabel} shown={approveLabel} />
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}
