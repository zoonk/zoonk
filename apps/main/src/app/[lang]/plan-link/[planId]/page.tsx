import { CatalogAsideBlock } from "@/components/catalog/catalog-aside";
import { NotFoundPage } from "@/components/errors/not-found-page";
import { HERO_CLASS, HERO_LEAD_CLASS } from "@/components/public/landing-styles";
import { NumberedRows } from "@/components/public/numbered-rows";
import { PublicNotFound } from "@/components/public/public-not-found";
import { PublicPage, PublicPageSkeleton } from "@/components/public/public-page";
import { StartBlock, getStartControlClassName } from "@/components/public/public-start";
import { ClientMessagesProvider } from "@/i18n/client-messages-provider";
import { Link, redirect } from "@/i18n/navigation";
import { getPlanLinkStartHref } from "@/lib/public/public-hrefs";
import { getMinutesFormatter } from "@/lib/public/public-labels";
import { getPlanLink } from "@zoonk/core/plans/get-plan-link";
import { getSession } from "@zoonk/core/users/get-session";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { PlanPhaseName } from "@zoonk/learn/plan/plan-phase-name";
import { cn } from "@zoonk/ui/lib/utils";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { PlanLinkStartBar } from "./plan-link-start-bar";
import { PlanLinkTracker } from "./plan-link-tracker";
import { startPlanAction } from "./start-plan-action";
import { StartPlanForm } from "./start-plan-form";

type Props = PageProps<"/[lang]/plan-link/[planId]">;

const MINUTES_PER_HOUR = 60;

function approximateMinutes(hours: number): number {
  const minutes = Math.round(hours * MINUTES_PER_HOUR);
  return minutes < MINUTES_PER_HOUR ? minutes : Math.round(hours) * MINUTES_PER_HOUR;
}

/** Only the subject shows in titles and previews: never the owner, their progress or answers. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getExtracted();
  const { planId } = await params;
  const result = await getPlanLink(planId);
  const subject = result.status === "ready" ? result.outline.subject : null;

  return {
    description: subject?.description ?? undefined,
    robots: { follow: false, index: false },
    title: subject ? t("A plan for {subject}", { subject: subject.title }) : t("A study plan"),
  };
}

async function PlanLinkBody({ params }: Props) {
  const t = await getExtracted();
  const duration = await getMinutesFormatter();
  const { lang, planId } = await params;
  const [result, session] = await Promise.all([getPlanLink(planId), getSession()]);

  if (result.status !== "ready") {
    return (
      <NotFoundPage>
        <PublicNotFound />
      </NotFoundPage>
    );
  }

  if (result.owner) {
    redirect({ href: "/plan", locale: getSupportedLocaleFromLanguage(lang) });
  }

  const { outline } = result;

  const makeItYours = t(
    "You get your own plan for the same goal. It starts from what you already know.",
  );

  const startHref = getPlanLinkStartHref({ goal: outline.subject?.title ?? "", planId });

  return (
    <PublicPage
      hideStart
      rootClassName="max-sm:pb-[calc(--spacing(15)+1px+max(--spacing(4),env(safe-area-inset-bottom)))]"
    >
      <section aria-labelledby="plan-link-title" className={cn(HERO_CLASS, "pb-24 sm:pb-32")}>
        <PlanLinkTracker planId={planId} />

        <div className="min-w-0">
          <Eyebrow>{t("Someone shared their study plan with you")}</Eyebrow>

          <h1 className="text-headline mt-3" id="plan-link-title">
            {outline.subject?.title ?? t("A study plan")}
          </h1>

          {outline.subject?.description && (
            <p className={HERO_LEAD_CLASS}>{outline.subject.description}</p>
          )}

          {!session && (
            <p className={HERO_LEAD_CLASS}>
              {t(
                "We build you your own study plan for the same goal, for the time you have each day. Start free, no account needed.",
              )}
            </p>
          )}

          {session ? (
            <div className="mt-7 flex max-w-sm flex-col gap-3 sm:mt-9">
              <ClientMessagesProvider scope="learn">
                <StartPlanForm action={startPlanAction.bind(null, planId)} note={makeItYours} />
              </ClientMessagesProvider>
            </div>
          ) : (
            <StartBlock>
              <PlanLinkStartBar>
                <Link className={getStartControlClassName()} href={startHref}>
                  {t({
                    description:
                      "Button under a study plan someone else shared: the reader gets a plan of their own for the same goal.",
                    message: "Start my own plan",
                  })}
                </Link>
              </PlanLinkStartBar>
            </StartBlock>
          )}
        </div>

        <CatalogAsideBlock
          facts={t("~{time} of study", {
            time: duration(Math.max(1, approximateMinutes(outline.hours))),
          })}
          id="plan-link-phases"
          title={t({
            description: "Heading over the list of a shared study plan's parts. “it” is the plan.",
            message: "What's in it",
          })}
        >
          <NumberedRows
            rows={outline.phases.map((phase, index) => ({
              description: phase.milestone ?? undefined,
              id: String(index),
              title: <PlanPhaseName phase={{ index, kind: "learn", name: phase.name }} />,
            }))}
          />
        </CatalogAsideBlock>
      </section>
    </PublicPage>
  );
}

export default function PlanLinkPage(props: Props) {
  return (
    <Suspense fallback={<PublicPageSkeleton />}>
      <PlanLinkBody {...props} />
    </Suspense>
  );
}
