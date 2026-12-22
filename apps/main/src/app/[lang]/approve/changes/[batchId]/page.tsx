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
import { ChangesReview } from "@zoonk/review/changes-review";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { formatPrice } from "@zoonk/utils/currency";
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

async function getQuestion(changes: BrandChangeReview["changes"]) {
  const t = await getExtracted();
  const items = changes.flatMap((change) => change.items);
  const release = items.find((item) => item.kind === "release");
  const count = changes.length;

  if (release) {
    return t("Update your course to {release}?", { release: release.name });
  }

  return items.every((item) => item.kind === "rewrite")
    ? t("{count, plural, one {Write this lesson again?} other {Write # lessons again?}}", { count })
    : t("{count, plural, one {Publish this change?} other {Publish these # changes?}}", { count });
}

async function getTitle({
  canApprove,
  changes,
  costCents,
  finishing,
  waitingIds,
}: BrandChangeReview) {
  const t = await getExtracted();
  const statuses = new Set(changes.map((change) => change.status));
  const count = changes.length;

  if (waitingIds.length > 0 || finishing) {
    return canApprove
      ? getQuestion(changes)
      : t("{count, plural, one {Waiting for approval} other {# changes waiting for approval}}", {
          count,
        });
  }

  if (changes.some((change) => change.status === "proposed" && change.media === "waiting")) {
    return t("Drawing the pictures");
  }

  if (statuses.size === 1) {
    if (statuses.has("applied") && costCents > 0) {
      return t("Approved. The new lessons are on their way");
    }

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

/** While some wait, one a newer change took the place of has nothing left to decide. */
function listShown({ changes, finishing, waitingIds }: BrandChangeReview) {
  return waitingIds.length > 0 || finishing
    ? changes.filter((change) => change.status !== "withdrawn")
    : changes;
}

/** One outcome for all is the title's to say. */
async function getOutcomes(changes: BrandChangeReview["changes"]) {
  const t = await getExtracted();

  const stale = t(
    "Someone changed this in the meantime, so it wasn’t published. Ask for it again.",
  );

  return new Set(changes.map((change) => change.status)).size > 1
    ? { applied: t("Published"), rejected: t("Turned down"), stale, withdrawn: t("Taken back") }
    : { stale };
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

  const { canApprove, company, costCents, finishing, hasPasskey, reason } = review;
  const changes = listShown(review);

  const [t, words, title, outcomes] = await Promise.all([
    getExtracted(),
    getReviewWords(),
    getTitle({ ...review, changes }),
    getOutcomes(changes),
  ]);

  const content = (
    <>
      <ApprovalHeading company={company} title={title}>
        <ProposedBy {...review} />
        {reason && <p className="wrap-anywhere">{reason}</p>}
      </ApprovalHeading>
      <ChangesReview changes={changes} notes={outcomes} words={words} />
      {costCents > 0 && review.waitingIds.length > 0 && (
        <p>
          {t("About {price} of AI usage, on your company’s bill.", {
            price: formatPrice(costCents, "usd", locale),
          })}
          {review.limitReached && (
            <span className="block">
              {t("Your monthly limit is full, so they wait until there’s room.")}
            </span>
          )}
        </p>
      )}
    </>
  );

  return (
    <AccountFrame className="max-w-134" person={session.user}>
      {canApprove && (review.waitingIds.length > 0 || finishing) ? (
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
          {content}
          <PendingLink
            className={buttonVariants({ size: "lg", variant: "outline" })}
            href={review.returnTo}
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
