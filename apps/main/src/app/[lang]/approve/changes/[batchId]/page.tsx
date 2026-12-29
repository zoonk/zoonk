import { AccountActions, AccountContent, AccountFrame } from "@/components/account/account-frame";
import { getBrandChangeReview } from "@zoonk/core/brands/changes/get-brand-change-review";
import { getSession } from "@zoonk/core/users/get-session";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  ProposedBy,
  ReviewReason,
  ReviewedChanges,
  getReviewTitle,
  isMakingMedia,
  listNeeded,
} from "@zoonk/learner-web/brands/reviewed-changes";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { loginHref } from "@zoonk/learner-web/lib/auth/login-href";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { QUIET_ACTION_LINK_CLASS } from "@zoonk/ui/components/quiet-action";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { ApprovalHeading, ApprovalSkeleton } from "../../_components/approval-heading";
import { MissingApproval } from "../../_components/missing-approval";
import { ChangeDecision } from "./change-decision";
import { MakeMedia, MakeMediaActions } from "./make-media";

type Props = PageProps<"/[lang]/approve/changes/[batchId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Approve changes") };
}

async function Review({ params }: Props) {
  const { batchId } = await params;
  const [review, session] = await Promise.all([getBrandChangeReview({ batchId }), getSession()]);
  const locale = await getAppLocale();

  if (review.status === "unauthorized") {
    redirect({ href: loginHref({ locale, next: `/approve/changes/${batchId}` }), locale });
  }

  if (review.status !== "ready" || !session) {
    return <MissingApproval person={session?.user ?? null} />;
  }

  const [t, title] = await Promise.all([getExtracted(), getReviewTitle(review)]);

  const { canApprove, company, finishing, hasPasskey, limitReached } = review;
  const canDecide = canApprove && (review.waitingIds.length > 0 || finishing);
  const needs = listNeeded(review);
  const isMaking = isMakingMedia(review);

  const making = canApprove &&
    needs.length > 0 && {
      count: needs.length,
      onlyPictures: needs.every(({ kind }) => kind === "picture"),
      target: { batchId, organizationId: review.organizationId },
    };

  const done = t({
    description: "[button] Finishes an interaction, dismisses a screen, or returns from a result.",
    message: "Done",
  });

  const content = (
    <>
      <ApprovalHeading company={company} title={title}>
        <ProposedBy {...review} />
        <ReviewReason {...review} />
      </ApprovalHeading>
      <ReviewedChanges {...review} />
      {canDecide && making && <MakeMedia {...making} />}
      {isMaking && limitReached && (
        <p>{t("Your monthly limit is full. The pictures wait until it’s raised.")}</p>
      )}
      {isMaking && !limitReached && <RefreshUntilReady again={t("Check again")} />}
    </>
  );

  return (
    <AccountFrame person={session.user} wide>
      {canDecide ? (
        <ChangeDecision
          cancelHref={review.returnTo}
          hasPasskey={hasPasskey}
          person={session.user}
          target={{
            batchId,
            finishing,
            fixIds: review.waitingIds,
            organizationId: review.organizationId,
            reviewed: review.reviewed,
          }}
        >
          {content}
        </ChangeDecision>
      ) : (
        <>
          <AccountContent>{content}</AccountContent>
          {making ? (
            <MakeMediaActions {...making}>
              <PendingLink className={QUIET_ACTION_LINK_CLASS} href={review.returnTo}>
                {done}
              </PendingLink>
            </MakeMediaActions>
          ) : (
            <AccountActions>
              <EnterLink href={review.returnTo} link={PendingLink}>
                {done}
              </EnterLink>
            </AccountActions>
          )}
        </>
      )}
    </AccountFrame>
  );
}

export default function ApproveChangesPage(props: Props) {
  return (
    <Suspense
      fallback={
        <AccountFrame person={null} wide>
          <ApprovalSkeleton />
        </AccountFrame>
      }
    >
      <Review {...props} />
    </Suspense>
  );
}
