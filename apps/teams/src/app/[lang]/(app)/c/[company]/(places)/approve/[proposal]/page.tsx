import { type Decision, DecisionBar } from "@/components/approve/decision-bar";
import { Proposal, type SeenProposal } from "@/components/approve/proposal";
import { ReadingParts } from "@/components/approve/reading-parts";
import { HeadLine, ThingHead } from "@/components/look/thing-head";
import { getCompanyPath } from "@/lib/company-paths";
import { getTargets } from "@/lib/lead-reads";
import { getMyCompany } from "@/lib/my-company";
import { getProposal, getWritingCost } from "@/lib/my-trainings";
import { leadsPeople, runsCompany } from "@/lib/places";
import { missing, readyOrMissing } from "@/lib/ready-or-missing";
import { toBillCents } from "@zoonk/company-prices/team-amounts";
import { getBrandChangeReview } from "@zoonk/core/brands/changes/get-brand-change-review";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { listNeeded } from "@zoonk/learner-web/brands/reviewed-changes";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { formatPrice } from "@zoonk/utils/currency";
import { SparklesIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/approve/[proposal]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("From your AI") };
}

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

function listUnread({ parts, problem }: SeenProposal): Decision["unread"] {
  const unread = problem === "unread" ? parts.filter(({ isOpened }) => !isOpened) : [];

  return {
    areLessons: unread.every(({ place }) => place !== null),
    ids: unread.map(({ id }) => id),
  };
}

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
    getWritingCost({ company }).then(readyOrMissing),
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

/** Whoever writes courses and leads nobody is told only how many they are. */
async function findFaces({
  company,
  give,
  mine,
}: {
  company: string;
  give: SeenProposal["give"];
  mine: MyCompany;
}) {
  const targets = give && leadsPeople(mine) ? await getTargets(company) : null;
  const groups = targets?.status === "ready" ? targets.data.groups : [];

  return groups
    .filter(({ id }) => give?.groups?.some((group) => group.id === id) ?? true)
    .flatMap(({ faces }) => faces);
}

async function Approve({ params }: Pick<Props, "params">) {
  const [t, { company, proposal: proposalId }, mine] = await Promise.all([
    getExtracted(),
    params,
    getMyCompany(params),
  ]);

  if (!mine) {
    return missing();
  }

  const proposal = readyOrMissing(await getProposal({ company, proposalId }));
  const { batchId, give, message, problem, reason, state, via } = proposal;
  const review = batchId ? await getBrandChangeReview({ batchId }) : null;
  const runs = runsCompany(mine);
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
    <ReadingParts>
      <PlaceChildPage
        back={{ href: getCompanyPath(company, "/courses"), label: t("Courses") }}
        bar={
          isOpen && (
            <DecisionBar
              batchId={batchId}
              company={company}
              mayApprove={runs || (!give && !message)}
              media={media}
              organizationId={mine.id}
              price={price}
              proposalId={proposal.id}
              reviewed={proposal.reviewed}
              state={state}
              unread={listUnread(proposal)}
            />
          )
        }
        header={
          <ThingHead
            ground={{ company: mine.color }}
            picture={give?.picture ?? null}
            title={name ?? titles[state]}
          >
            {name && (
              <HeadLine>
                <SparklesIcon aria-hidden="true" />
                {titles[state]}
              </HeadLine>
            )}
            {reason && <p className="max-w-prose text-base wrap-anywhere">{reason}</p>}
          </ThingHead>
        }
      >
        <Proposal
          company={company}
          faces={await findFaces({ company, give, mine })}
          proposal={proposal}
          review={review?.status === "ready" ? review : null}
        />
        {media === "making" && <RefreshUntilReady again={t("Check again")} />}
      </PlaceChildPage>
    </ReadingParts>
  );
}

export default async function ApprovePage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense fallback={<PlaceChildPageSkeleton back={t("Courses")} />}>
      <Approve params={params} />
    </Suspense>
  );
}
