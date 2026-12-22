import { AccountFrame } from "@/components/account/account-frame";
import {
  type BrandChangeReview,
  getBrandChangeReview,
} from "@zoonk/core/brands/changes/get-brand-change-review";
import { getSession } from "@zoonk/core/users/get-session";
import { getReviewWords } from "@zoonk/learner-web/brands/review-words";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { loginHref } from "@zoonk/learner-web/lib/auth/login-href";
import { ChangeReview } from "@zoonk/review/change-review";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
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

async function getTitle({ canApprove, changes, finishing, waitingIds }: BrandChangeReview) {
  const t = await getExtracted();
  const statuses = new Set(changes.map((change) => change.status));
  const count = changes.length;

  if (waitingIds.length > 0 || finishing) {
    return canApprove
      ? t("{count, plural, one {Publish this change?} other {Publish these # changes?}}", { count })
      : t("{count, plural, one {Waiting for approval} other {# changes waiting for approval}}", {
          count,
        });
  }

  if (changes.some((change) => change.status === "proposed" && change.media === "waiting")) {
    return t("Drawing the pictures");
  }

  if (statuses.size === 1) {
    if (statuses.has("applied")) {
      return t("{count, plural, one {Change published} other {# changes published}}", { count });
    }

    if (statuses.has("rejected") || statuses.has("withdrawn")) {
      return t(
        "{count, plural, one {This change was turned down} other {These changes were turned down}}",
        { count },
      );
    }
  }

  return t("Not everything was published");
}

async function ProposedBy({ proposer, via }: Pick<BrandChangeReview, "proposer" | "via">) {
  const t = await getExtracted();

  if (!proposer) {
    return null;
  }

  const { name } = proposer;

  return (
    <div className="flex items-center gap-3 text-sm">
      <PersonAvatar person={proposer} size="default" />
      <span className="min-w-0 wrap-anywhere">
        {via
          ? t("Proposed by {name} via {tool}", { name, tool: via })
          : t("Proposed by {name}", { name })}
      </span>
    </div>
  );
}

async function ChangeStatus({
  status,
}: {
  status: BrandChangeReview["changes"][number]["status"];
}) {
  const t = await getExtracted();

  const words: Partial<Record<typeof status, string>> = {
    applied: t("Published"),
    rejected: t("Turned down"),
    stale: t("Someone changed this in the meantime, so it wasn’t published. Ask for it again."),
    withdrawn: t("Taken back"),
  };

  return words[status] ? <p className="text-muted-foreground text-sm">{words[status]}</p> : null;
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

  const [t, words, title] = await Promise.all([getExtracted(), getReviewWords(), getTitle(review)]);

  const { canApprove, changes, company, finishing, hasPasskey, reason, returnTo } = review;
  const isMixed = new Set(changes.map((change) => change.status)).size > 1;

  const content = (
    <>
      <ApprovalHeading company={company} title={title}>
        <ProposedBy {...review} />
        {reason && <p className="wrap-anywhere">{reason}</p>}
      </ApprovalHeading>
      {changes.map((change) => (
        <div className="flex flex-col gap-2" key={change.id}>
          <ChangeReview change={change} words={words} />
          {(isMixed || change.status === "stale") && <ChangeStatus status={change.status} />}
        </div>
      ))}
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
