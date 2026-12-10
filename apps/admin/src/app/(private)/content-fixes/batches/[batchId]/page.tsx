import {
  AdminDetailBody,
  AdminDetailColumns,
  AdminDetailHeader,
  AdminDetailHeaderSkeleton,
  AdminDetailPage,
} from "@/components/admin-detail";
import { AdminSection, AdminSectionEmpty, AdminSectionSkeleton } from "@/components/admin-section";
import { DetailField, DetailFields } from "@/components/detail-field";
import { getContentFixBatch } from "@/data/content-fixes/get-content-fix";
import { languagePairName } from "@/lib/language-filter";
import { LINK_CLASS } from "@/lib/link-class";
import { cn } from "@zoonk/ui/lib/utils";
import { getMainPageUrl } from "@zoonk/utils/url";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ContentFixChanges } from "../../_components/content-fix-changes";
import { RejectForm, ReviewBar, ReviewBarSkeleton } from "../../_components/content-fix-decision";
import { ContentFixEffects } from "../../_components/content-fix-effects";
import { ContentFixTechnicalDetails, proposalFacts } from "../../_components/content-fix-facts";
import { ContentFixMedia, canRetryMedia } from "../../_components/content-fix-media";
import { sharedPlace, sharedReason } from "../../content-fix-batch";
import { ContentFixStatusMark, contentFixState, findAppliedRevert } from "../../content-fix-status";
import { readContentFixViewer } from "../../content-fix-viewer";

type Props = PageProps<"/content-fixes/batches/[batchId]">;

type BatchFix = NonNullable<Awaited<ReturnType<typeof getContentFixBatch>>>[number];

const BATCH_PARENTS = [{ href: "/content-fixes", label: "Content fixes" }];

async function readBatch(params: Props["params"]) {
  const { batchId } = await params;
  const fixes = isUuid(batchId) ? await getContentFixBatch(batchId) : null;

  if (!fixes) {
    notFound();
  }

  return { batchId, fixes };
}

function getTitle(fixes: readonly BatchFix[]): string {
  return `${String(fixes.length)} content fixes`;
}

export const metadata: Metadata = { title: "Content fixes" };

export default function ContentFixBatchPage({ params }: Props) {
  return (
    <AdminDetailPage>
      <Suspense fallback={<BatchSkeleton />}>
        <BatchContent params={params} />
      </Suspense>
    </AdminDetailPage>
  );
}

/** Waiting for review, and of those, the ones a passkey can approve now (not waiting for its media). */
function waitingFixes(fixes: readonly BatchFix[]) {
  const waiting = fixes.filter((fix) => fix.status === "proposed");
  const approvable = waiting.filter((fix) => !fix.mediaOwedAt).map((fix) => fix.id);

  return { approvable, waiting };
}

function batchFacts(fixes: readonly BatchFix[]) {
  const [first] = fixes;
  const { waiting } = waitingFixes(fixes);

  return [
    waiting.length > 0 ? `${String(waiting.length)} waiting for review` : "All decided",
    ...(first ? proposalFacts(first) : []),
  ];
}

/** Fixes in different places are each named under Fixes, so this only counts them. */
function placesInWords(fixes: readonly BatchFix[]): string {
  const places = new Set(fixes.map((fix) => fix.location.trail.join(" › ")));
  return `${String(places.size)} places, each named under Fixes`;
}

function Where({ batchId, fixes }: { batchId: string; fixes: readonly BatchFix[] }) {
  const place = sharedPlace(fixes.map((fix) => fix.location.trail)).join(" › ");
  const [first] = fixes;

  return (
    <>
      <AdminSection title="Where">
        <DetailFields>
          <DetailField label="Content">{place || placesInWords(fixes)}</DetailField>
          <DetailField label="Language">
            {first?.location.language ? languagePairName(first.location) : null}
          </DetailField>
        </DetailFields>
      </AdminSection>

      <ContentFixTechnicalDetails>
        <DetailField label="Batch id">{batchId}</DetailField>
      </ContentFixTechnicalDetails>
    </>
  );
}

function fixesDescription({
  fixes,
  mine,
}: {
  fixes: readonly BatchFix[];
  mine: number;
}): string | undefined {
  const { approvable, waiting } = waitingFixes(fixes);

  const failed = waiting.filter((fix) => canRetryMedia(fix.media)).length;
  const failedToFind = fixes.length > 1 ? failed : 0;
  const preparing = waiting.length - approvable.length - failed;

  return (
    [
      waiting.length > 1 &&
        "Each fix applies on its own. Reject the ones you don't want, then approve the rest.",
      preparing === 1 && "1 can be approved once its media is ready.",
      preparing > 1 && `${String(preparing)} can be approved once their media is ready.`,
      failedToFind === 1 && "1 fix's media couldn't be made. Try again on it, or reject it.",
      failedToFind > 1 &&
        `${String(failedToFind)} fixes' media couldn't be made. Try again on each, or reject them.`,
      fixes.some((fix) => contentFixState(fix) === "applied") &&
        "To undo an applied fix, open it and propose undoing it.",
      mine > 0 &&
        `${mine === 1 ? "1 fix" : `${String(mine)} fixes`} you approved didn't finish applying. Finish applying puts ${mine === 1 ? "it" : "them"} live without your passkey and leaves the other fixes as they are.`,
    ]
      .filter(Boolean)
      .join(" ") || undefined
  );
}

/**
 * A fix waiting for review shows what it changes; a decided one is its place and outcome, with the
 * rest one tap away on its own page.
 */
function FixRow({
  fix,
  reason,
  sharedDepth,
}: {
  fix: BatchFix;
  reason: string | null;
  /** How much of each fix's place the batch shares, which "Where" already names. */
  sharedDepth: number;
}) {
  const revert = findAppliedRevert(fix);
  const isWaiting = fix.status === "proposed";
  const subject = fix.location.trail.at(-1) ?? "Deleted content";
  const place = fix.location.trail.slice(sharedDepth, -1).join(" › ");

  return (
    <li className="flex flex-col gap-3 py-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          {/* Named by what it changes, as its own page is, with where that sits under it, below the
              place the batch shares. */}
          <Link
            className={cn(LINK_CLASS, "font-medium wrap-break-word")}
            href={`/content-fixes/${fix.id}`}
            prefetch
          >
            {subject}
          </Link>
          {place && <span className="text-muted-foreground text-xs">{place}</span>}
          <p className="text-sm">
            <ContentFixStatusMark state={contentFixState(fix)} />
            {fix.staleReason && <span className="text-muted-foreground"> · {fix.staleReason}</span>}
            {revert && (
              <>
                <span className="text-muted-foreground"> · </span>
                <Link className={LINK_CLASS} href={`/content-fixes/${revert.id}`} prefetch>
                  The fix that undoes it
                </Link>
              </>
            )}
          </p>
        </div>

        {/* 3 px up, so the 30 px button's label shares the title's first line, as in a table row. */}
        {isWaiting && (
          <div className="-mt-0.75 shrink-0">
            <RejectForm fixId={fix.id} size="sm" />
          </div>
        )}
      </div>

      {fix.reason !== reason && (
        <p className="max-w-2xl text-sm leading-6 wrap-break-word whitespace-pre-wrap">
          {fix.reason}
        </p>
      )}

      {isWaiting && (
        <>
          <ContentFixChanges compact fix={fix} />
          <ContentFixMedia fix={fix} />
          <div className="flex flex-col gap-2">
            <span className="text-muted-foreground text-xs">What else approving does</span>
            <ContentFixEffects fix={fix} />
          </div>
        </>
      )}
    </li>
  );
}

function Fixes({
  fixes,
  mine,
  reason,
}: {
  fixes: readonly BatchFix[];
  mine: number;
  reason: string | null;
}) {
  const sharedDepth = sharedPlace(fixes.map((fix) => fix.location.trail)).length;

  return (
    <AdminSection description={fixesDescription({ fixes, mine })} title="Fixes">
      <ol className="divide-y border-t">
        {fixes.map((fix) => (
          <FixRow fix={fix} key={fix.id} reason={reason} sharedDepth={sharedDepth} />
        ))}
      </ol>
    </AdminSection>
  );
}

/** "Reject the waiting fix", "Approve the 3 waiting": the part of a batch still to decide. */
function waitingLabel(verb: string, count: number): string {
  return count === 1 ? `${verb} the waiting fix` : `${verb} the ${String(count)} waiting`;
}

function rejectFor(fixes: readonly BatchFix[]) {
  const { waiting } = waitingFixes(fixes);
  const [only] = waiting;

  if (!only) {
    return;
  }

  // One waiting fix is rejected on its own row, so the bar only approves it.
  if (waiting.length === 1) {
    return;
  }

  return {
    batchId: only.batchId,
    label:
      waiting.length === fixes.length
        ? `Reject all ${String(waiting.length)}`
        : waitingLabel("Reject", waiting.length),
  };
}

function approveLabel({
  approvable,
  fixes,
}: {
  approvable: readonly string[];
  fixes: readonly BatchFix[];
}): string {
  return approvable.length === fixes.length
    ? `Approve all ${String(approvable.length)} with passkey`
    : `${waitingLabel("Approve", approvable.length)} with passkey`;
}

async function BatchContent({ params }: Pick<Props, "params">) {
  const [{ batchId, fixes }, viewer] = await Promise.all([
    readBatch(params),
    readContentFixViewer(),
  ]);

  // A batch of one is its fix: the CLI's review link opens the fix's own page.
  if (fixes.length === 1 && fixes[0]) {
    redirect(`/content-fixes/${fixes[0].id}`);
  }

  const reason = sharedReason(fixes);
  const { approvable, waiting } = waitingFixes(fixes);
  const mine = fixes.filter((fix) => fix.status === "approved" && fix.deciderId === viewer.id);

  return (
    <>
      <AdminDetailHeader
        facts={batchFacts(fixes)}
        parents={BATCH_PARENTS}
        title={getTitle(fixes)}
      />

      {/* The batch's decision: reject what's left, then approve it with a passkey. With nothing left
          to approve, whoever approved fixes that didn't apply finishes them here. */}
      <AdminDetailBody
        bar={
          approvable.length > 0 || waiting.length > 1 || mine.length > 0 ? (
            <ReviewBar
              approveLabel={approveLabel({ approvable, fixes })}
              batchId={batchId}
              finishing={mine.length}
              fixIds={approvable}
              hasPasskey={viewer.hasPasskey}
              reject={rejectFor(fixes)}
              settingsUrl={getMainPageUrl({ locale: "en", path: "/profile" })}
            />
          ) : null
        }
      >
        <AdminDetailColumns aside={<Where batchId={batchId} fixes={fixes} />}>
          <AdminSection title="Why">
            {reason ? (
              <p className="max-w-2xl text-sm leading-6 wrap-break-word whitespace-pre-wrap">
                {reason}
              </p>
            ) : (
              <AdminSectionEmpty>Each fix gives its own reason, below.</AdminSectionEmpty>
            )}
          </AdminSection>

          <Fixes fixes={fixes} mine={mine.length} reason={reason} />
        </AdminDetailColumns>
      </AdminDetailBody>
    </>
  );
}

function BatchSkeleton() {
  return (
    <>
      <AdminDetailHeaderSkeleton parents={BATCH_PARENTS} />

      <AdminDetailBody bar={<ReviewBarSkeleton batch />}>
        <AdminDetailColumns aside={<AdminSectionSkeleton rows={2} />}>
          <AdminSectionSkeleton rows={2} />
          <AdminSectionSkeleton description rows={8} />
        </AdminDetailColumns>
      </AdminDetailBody>
    </>
  );
}
