import { ChangeDecision } from "@/components/dashboard/changes/change-decision";
import { DashboardChildPage, PendingTitle } from "@/components/dashboard/dashboard-page";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { CHANGE_ACTIONS } from "@/lib/dashboard/editor-actions";
import {
  type BrandChangeReview,
  getBrandChangeReview,
} from "@zoonk/core/brands/changes/get-brand-change-review";
import { getBrandReviewUrl } from "@zoonk/core/brands/changes/review-url";
import { UndoChange } from "@zoonk/editor/changes/undo-change";
import {
  ProposedBy,
  ReviewReason,
  ReviewedChanges,
  getReviewTitle,
  isMakingMedia,
} from "@zoonk/learner-web/brands/reviewed-changes";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { needsBoard } from "@zoonk/review/lesson-board";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/changes/[batchId]">;

async function BackToChanges({
  children,
  ...page
}: Omit<React.ComponentProps<typeof DashboardChildPage>, "back">) {
  const t = await getExtracted();

  return (
    <DashboardChildPage back={{ href: "/dashboard/changes", label: t("Changes") }} {...page}>
      {children}
    </DashboardChildPage>
  );
}

/** Why it can't be approved yet, though it can already be turned down. */
async function getHold({ changes, limitReached, waitingIds }: BrandChangeReview) {
  const t = await getExtracted();

  if (waitingIds.length > 0 || !isMakingMedia({ changes })) {
    return null;
  }

  return limitReached
    ? t("Your monthly limit is full. The pictures wait until it’s raised.")
    : t("You can approve it once its pictures are ready.");
}

async function Review({ params }: Props) {
  const { batchId } = await params;
  const review = readyOrMissing(await getBrandChangeReview({ batchId }));
  const { canApprove, changes, finishing, isYours } = review;
  const isOpen = finishing || changes.some((change) => change.status === "proposed");

  const [t, title, hold] = await Promise.all([
    getExtracted(),
    getReviewTitle(review),
    getHold(review),
  ]);

  return (
    <BackToChanges
      actions={review.canUndo && <UndoChange actions={CHANGE_ACTIONS} target={{ batchId }} />}
      bar={
        isOpen &&
        (canApprove || isYours) && (
          <ChangeDecision
            approveUrl={canApprove ? getBrandReviewUrl(batchId) : null}
            batchId={batchId}
            canReject={canApprove}
            waiting={hold}
          />
        )
      }
      measure={needsBoard(review) ? undefined : "column"}
      title={title}
    >
      <ProposedBy {...review} />
      <ReviewReason {...review} />
      <ReviewedChanges {...review} />
      {isMakingMedia(review) && !review.limitReached && (
        <RefreshUntilReady again={t("Check again")} />
      )}
    </BackToChanges>
  );
}

export default function ChangePage(props: Props) {
  return (
    <Suspense
      fallback={
        <BackToChanges measure="column" title={<PendingTitle />}>
          <RowsSkeleton />
        </BackToChanges>
      }
    >
      <Review {...props} />
    </Suspense>
  );
}
