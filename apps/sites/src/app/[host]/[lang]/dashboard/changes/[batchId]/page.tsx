import { ChangeDecision } from "@/components/dashboard/changes/change-decision";
import { UndoChange } from "@/components/dashboard/changes/undo-change";
import { DashboardChildPage, PendingTitle } from "@/components/dashboard/dashboard-page";
import { RowsSkeleton } from "@/components/dashboard/rows-skeleton";
import { readyOrMissing } from "@/lib/dashboard-answer";
import {
  type BrandChangeReview,
  getBrandChangeReview,
} from "@zoonk/core/brands/changes/get-brand-change-review";
import { getBrandReviewUrl } from "@zoonk/core/brands/changes/review-url";
import {
  ProposedBy,
  ReviewedChanges,
  getReviewTitle,
} from "@zoonk/learner-web/brands/reviewed-changes";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/changes/[batchId]">;

async function BackToChanges({
  children,
  ...page
}: Omit<React.ComponentProps<typeof DashboardChildPage>, "back" | "measure">) {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/changes", label: t("Changes") }}
      measure="column"
      {...page}
    >
      {children}
    </DashboardChildPage>
  );
}

/** Why it can't be approved yet, though it can already be turned down. */
async function getHold({ changes, limitReached, waitingIds }: BrandChangeReview) {
  const t = await getExtracted();
  const drawing = changes.some((change) => change.media === "waiting");

  if (waitingIds.length > 0 || !drawing) {
    return null;
  }

  return limitReached
    ? t("Your monthly limit is full. The pictures wait until it’s raised.")
    : t("You can approve it once its pictures are ready.");
}

async function Review({ params }: Props) {
  const { batchId } = await params;
  const review = readyOrMissing(await getBrandChangeReview({ batchId }));
  const { canApprove, changes, finishing, isYours, reason } = review;
  const isOpen = finishing || changes.some((change) => change.status === "proposed");
  const isLive = changes.every((change) => change.status === "applied");
  const [title, hold] = await Promise.all([getReviewTitle(review), getHold(review)]);

  return (
    <BackToChanges
      actions={isLive && !review.undone && <UndoChange target={{ batchId }} />}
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
      title={title}
    >
      <ProposedBy {...review} />
      {reason && <p className="wrap-anywhere">{reason}</p>}
      <ReviewedChanges changes={changes} />
    </BackToChanges>
  );
}

export default function ChangePage(props: Props) {
  return (
    <Suspense
      fallback={
        <BackToChanges title={<PendingTitle />}>
          <RowsSkeleton />
        </BackToChanges>
      }
    >
      <Review {...props} />
    </Suspense>
  );
}
