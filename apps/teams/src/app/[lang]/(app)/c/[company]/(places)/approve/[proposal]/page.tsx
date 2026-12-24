import { type Decision, DecisionBar } from "@/components/approve/decision-bar";
import { Proposal, type SeenProposal } from "@/components/approve/proposal";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompany } from "@/lib/my-company";
import { getProposal, getWritingCost } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { toBillCents } from "@zoonk/company-prices/team-amounts";
import { getBrandChangeReview } from "@zoonk/core/brands/changes/get-brand-change-review";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { listNeeded } from "@zoonk/learner-web/brands/reviewed-changes";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { formatPrice } from "@zoonk/utils/currency";
import { SparklesIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/approve/[proposal]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("From your AI") };
}

/** What it's called: the course their AI wrote, or the thing it asks to give. */
function findName({
  proposal: { give, newCourse },
  review,
}: {
  proposal: SeenProposal;
  review: Awaited<ReturnType<typeof getBrandChangeReview>> | null;
}): string | null {
  if (!newCourse) {
    return give?.thing ?? null;
  }

  return review?.status === "ready" ? (review.changes[0]?.title ?? null) : null;
}

/** Where its pictures and recordings are, when nobody can say yes before they're made. */
async function findMedia({
  company,
  problem,
  review,
}: {
  company: string;
  problem: SeenProposal["problem"];
  review: Awaited<ReturnType<typeof getBrandChangeReview>> | null;
}): Promise<Pick<Decision, "media" | "price">> {
  if (problem !== "media" || review?.status !== "ready") {
    return { media: null, price: null };
  }

  if (listNeeded(review).length === 0) {
    return { media: review.limitReached ? "full" : "making", price: null };
  }

  const [t, locale, cost] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getWritingCost(company).then(readyOrMissing),
  ]);

  const { currency } = cost;
  const cents = toBillCents({ currency, usdCents: review.mediaCents });

  return {
    media: "needed",
    price: t({
      description:
        "[price-estimate] Beside a button that writes lessons. {price} is a price, such as $1.20.",
      message: "About {price}",
      values: { price: formatPrice(cents, currency, locale) },
    }),
  };
}

async function Approve({ params }: Pick<Props, "params">) {
  const [t, { company, proposal: proposalId }, mine] = await Promise.all([
    getExtracted(),
    params,
    getMyCompany(params),
  ]);

  if (!mine) {
    notFound();
  }

  const proposal = readyOrMissing(await getProposal({ company, proposalId }));
  const { batchId, give, message, problem, state, via } = proposal;
  const review = batchId ? await getBrandChangeReview({ batchId }) : null;
  const runs = mine.role === "runs" || mine.role === "owns";
  const name = findName({ proposal, review });

  const { media, price } = await findMedia({ company, problem, review });
  const isOpen = state === "waiting" || state === "approved";

  const titles = {
    applied: t("You approved this"),
    approved: t("This isn’t finished"),
    declined: t("You turned this down"),
    waiting: via
      ? t({
          description:
            "Title of something an AI made or asks for. {tool} is the AI, such as Claude.",
          message: "{tool} made this",
          values: { tool: via },
        })
      : t("Your AI made this"),
    withdrawn: t("Your AI took this back"),
  };

  return (
    <PlaceChildPage
      back={{ href: getCompanyPath(company, "/courses"), label: t("Courses") }}
      bar={
        isOpen && (
          <DecisionBar
            batchId={batchId}
            company={company}
            isUnread={problem === "unread"}
            mayApprove={runs || (!give && !message)}
            media={media}
            organizationId={mine.id}
            price={price}
            proposalId={proposal.id}
            reviewed={proposal.reviewed}
            state={state}
          />
        )
      }
      title={name ?? titles[state]}
    >
      {name && (
        <p className="text-muted-foreground flex items-center gap-2">
          <SparklesIcon aria-hidden="true" className="size-4 shrink-0" />
          {titles[state]}
        </p>
      )}
      <Proposal
        company={company}
        proposal={proposal}
        review={review?.status === "ready" ? review : null}
      />
      {media === "making" && <RefreshUntilReady again={t("Check again")} />}
    </PlaceChildPage>
  );
}

async function ApproveOnItsWay({ params }: Pick<Props, "params">) {
  const [t, { company }] = await Promise.all([getExtracted(), params]);

  return (
    <PlaceChildPage
      back={{ href: getCompanyPath(company, "/courses"), label: t("Courses") }}
      title={<PendingTitle />}
    >
      <RowsSkeleton />
    </PlaceChildPage>
  );
}

export default function ApprovePage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <Suspense fallback={null}>
          <ApproveOnItsWay params={params} />
        </Suspense>
      }
    >
      <Approve params={params} />
    </Suspense>
  );
}
