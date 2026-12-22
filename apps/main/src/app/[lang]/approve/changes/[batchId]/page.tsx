import { AccountFrame } from "@/components/account/account-frame";
import { getBrandChangeReview } from "@zoonk/core/brands/changes/get-brand-change-review";
import { getSession } from "@zoonk/core/users/get-session";
import {
  ProposedBy,
  ReviewedChanges,
  getReviewTitle,
} from "@zoonk/learner-web/brands/reviewed-changes";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { loginHref } from "@zoonk/learner-web/lib/auth/login-href";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { ApprovalHeading, ApprovalSkeleton } from "../../_components/approval-heading";
import { MissingApproval } from "../../_components/missing-approval";
import { ChangeDecision } from "./change-decision";

type Props = PageProps<"/[lang]/approve/changes/[batchId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Approve changes") };
}

async function Review({ params }: Props) {
  const { batchId } = await params;
  const [review, session] = await Promise.all([getBrandChangeReview({ batchId }), getSession()]);

  if (review.status === "unauthorized") {
    const locale = await getAppLocale();
    redirect({ href: loginHref({ locale, next: `/approve/changes/${batchId}` }), locale });
  }

  if (review.status !== "ready" || !session) {
    return <MissingApproval person={session?.user ?? null} />;
  }

  const [t, title] = await Promise.all([getExtracted(), getReviewTitle(review)]);

  const { canApprove, changes, company, finishing, hasPasskey, reason, returnTo } = review;

  const content = (
    <>
      <ApprovalHeading company={company} title={title}>
        <ProposedBy {...review} />
        {reason && <p className="wrap-anywhere">{reason}</p>}
      </ApprovalHeading>
      <ReviewedChanges changes={changes} />
    </>
  );

  return (
    <AccountFrame className="max-w-134" person={session.user}>
      {canApprove && (review.waitingIds.length > 0 || finishing) ? (
        <ChangeDecision
          cancelHref={returnTo}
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
          {content}
          <PendingLink
            className={buttonVariants({ size: "lg", variant: "outline" })}
            href={returnTo}
          >
            {t("Done")}
          </PendingLink>
        </>
      )}
    </AccountFrame>
  );
}

export default function ApproveChangesPage(props: Props) {
  return (
    <Suspense
      fallback={
        <AccountFrame className="max-w-134" person={null}>
          <ApprovalSkeleton />
        </AccountFrame>
      }
    >
      <Review {...props} />
    </Suspense>
  );
}
