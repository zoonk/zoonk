import { DecisionBar } from "@/components/approve/decision-bar";
import { Proposal } from "@/components/approve/proposal";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompany } from "@/lib/my-company";
import { getProposal } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getBrandChangeReview } from "@zoonk/core/brands/changes/get-brand-change-review";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/approve/[proposal]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("From your AI") };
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
            mayApprove={runs || (!give && !message)}
            organizationId={mine.id}
            problem={problem}
            proposalId={proposal.id}
            reviewed={proposal.reviewed}
            state={state}
          />
        )
      }
      className="gap-10"
      title={titles[state]}
    >
      <Proposal
        company={company}
        proposal={proposal}
        review={review?.status === "ready" ? review : null}
      />
      {review?.status === "ready" && review.changes.some(({ media }) => media === "waiting") && (
        <RefreshUntilReady again={t("Check again")} />
      )}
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
