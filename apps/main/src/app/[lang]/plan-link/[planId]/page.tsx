import { SafariBannerTag } from "@/components/marketing/app-download/app-banner";
import { PageStartMark } from "@/components/public/page-start";
import { PublicNotFound } from "@/components/public/public-not-found";
import { PublicPage, PublicPageSkeleton } from "@/components/public/public-page";
import { getStartControlClassName } from "@/components/public/public-start";
import { FieldSkeleton, WordsSkeleton } from "@/components/public/words-skeleton";
import { ClientMessagesProvider } from "@/i18n/client-messages-provider";
import { getTotalDurationLabel } from "@/lib/public/public-labels";
import { findGoalStartLimit } from "@zoonk/core/entitlements/find-goal-start-limit";
import { getPathLink } from "@zoonk/core/plans/get-plan-link";
import { type PathLinkOutline } from "@zoonk/core/plans/plan-link-contract";
import { getSession } from "@zoonk/core/users/get-session";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { SharedPlanPath } from "@zoonk/learn/plan/shared-plan-path";
import { getGoalRoom } from "@zoonk/learn/shell/goal-room";
import { LearnerProvider } from "@zoonk/learner-web/components/learn/learner-provider";
import { Link, redirect } from "@zoonk/learner-web/i18n/navigation";
import { getPlanLinkStartHref } from "@zoonk/learner-web/lib/goals/goal-start-hrefs";
import { getHeldGoals } from "@zoonk/learner-web/lib/goals/held-goals";
import { readLearnerSummary } from "@zoonk/learner-web/lib/learner/read-learner-summary";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Field, Headline } from "@zoonk/ui/components/poster-field";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { UsersIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { PlanLinkStartBar } from "./plan-link-start-bar";
import { PlanLinkTracker } from "./plan-link-tracker";
import { SharedPlanAtLimit } from "./shared-plan-at-limit";
import { startPlanAction } from "./start-plan-action";
import { StartPlanForm } from "./start-plan-form";
import "@/components/public/public-site.css";

type Props = PageProps<"/[lang]/plan-link/[planId]">;

const READOUT_CLASS =
  "text-muted-foreground text-compact font-medium [&_strong]:text-foreground [&_strong]:me-1";

/** The learn screens' words and routes, which a start's actions and the goal slots read. */
function LearnScope({ children }: { children: React.ReactNode }) {
  return (
    <ClientMessagesProvider scope="learn">
      <LearnerProvider>{children}</LearnerProvider>
    </ClientMessagesProvider>
  );
}

function strongLessons(chunks: React.ReactNode) {
  return <strong className="text-readout sm:text-readout-public">{chunks}</strong>;
}

async function PlanReadout({ outline }: { outline: PathLinkOutline }) {
  const t = await getExtracted();

  return (
    <div className="mt-6 flex max-w-xl flex-col gap-3" data-slot="plan-link-readout">
      <div className="flex flex-wrap items-baseline gap-x-8 gap-y-1">
        <p className={READOUT_CLASS}>
          {t.rich(
            "{count, plural, one {<strong>#</strong> lesson} other {<strong>#</strong> lessons}}",
            { count: outline.lessons, strong: strongLessons },
          )}
        </p>
        <BigQuantity className="text-3xl">
          {await getTotalDurationLabel(outline.estimatedMinutes)}
        </BigQuantity>
      </div>
    </div>
  );
}

/** A signed-in learner whose goals fill every slot: those goals, to choose one to pause. */
async function loadHeldGoals(signedIn: boolean) {
  if (!signedIn) {
    return null;
  }

  const limit = await findGoalStartLimit();

  if (limit?.resource !== "activeGoals" || limit.tier === "guest") {
    return null;
  }

  const summary = await readLearnerSummary();

  const goals = getHeldGoals(summary?.goals ?? []);

  return { goalRoom: getGoalRoom({ active: goals.length, limit: limit.limit }), goals };
}

/** Only the subject shows in titles and previews: never the owner, their progress or answers. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getExtracted();
  const { planId } = await params;
  const result = await getPathLink(planId);
  const subject = result.status === "ready" ? result.outline.subject : null;

  return {
    description: subject?.description ?? undefined,
    robots: { follow: false, index: false },
    title: subject ? t("A plan for {subject}", { subject: subject.title }) : t("A study plan"),
  };
}

function PlanField({
  children,
  ...props
}: Pick<React.ComponentProps<typeof Field>, "aria-labelledby" | "children" | "className">) {
  return (
    <Field first tone="sky" {...props}>
      <div className="st-wrap st-shared-plan">{children}</div>
    </Field>
  );
}

async function PlanLabel() {
  const t = await getExtracted();

  return (
    <Eyebrow icon={<UsersIcon aria-hidden="true" />}>
      {t({
        description: "Over the title of a study plan someone else shared with the reader.",
        message: "Shared plan",
      })}
    </Eyebrow>
  );
}

async function PlanTopics({ children }: { children: React.ReactNode }) {
  const t = await getExtracted();

  return (
    <div className="st-shared-plan-path st-card">
      <section aria-labelledby="plan-link-topics" className="flex flex-col gap-3">
        <h2 className="text-reading leading-snug font-semibold" id="plan-link-topics">
          {t({
            description: "Heading over the list of a shared study plan's parts. “it” is the plan.",
            message: "What’s in it",
          })}
        </h2>

        {children}
      </section>
    </div>
  );
}

async function PlanLinkBody({ params }: Props) {
  const t = await getExtracted();
  const { lang, planId } = await params;
  const [result, session] = await Promise.all([getPathLink(planId), getSession()]);
  const heldGoals = await loadHeldGoals(Boolean(session));

  if (result.status !== "ready") {
    return <PublicNotFound />;
  }

  if (result.owner) {
    redirect({ href: "/plan", locale: getSupportedLocaleFromLanguage(lang) });
  }

  const { outline } = result;

  const makeItYours = t(
    "You get your own plan for the same goal. It starts from what you already know.",
  );

  // A plan on a private course has no name to start from, so the learner types their own goal.
  const startsHere = outline.subject !== null;
  const title = outline.subject?.title ?? t("A study plan");

  return (
    <PublicPage
      hideStart
      tone="sky"
      rootClassName="max-sm:pb-[calc(--spacing(15)+1px+max(--spacing(4),env(safe-area-inset-bottom)))]"
    >
      <PlanLinkTracker planId={planId} />
      <PlanField aria-labelledby="plan-link-title">
        <div className="min-w-0">
          <PlanLabel />

          <Headline as="h1" className="mt-5" id="plan-link-title">
            {title}
          </Headline>

          {outline.lessons > 0 && <PlanReadout outline={outline} />}

          {!heldGoals && outline.subject?.description && (
            <p className="st-lead">{outline.subject.description}</p>
          )}

          {!session && (
            <p className="st-lead">
              {t(
                "We build you your own study plan for the same goal, from what you already know. Start free, no account needed.",
              )}
            </p>
          )}

          {heldGoals && (
            <LearnScope>
              <SharedPlanAtLimit
                goalRoom={heldGoals.goalRoom}
                goals={heldGoals.goals}
                planId={planId}
                title={title}
              />
            </LearnScope>
          )}

          {startsHere && !heldGoals && (
            <div className="mt-7 flex max-w-sm flex-col gap-3 sm:mt-9">
              <LearnScope>
                <StartPlanForm
                  action={startPlanAction.bind(null, planId)}
                  note={session ? makeItYours : undefined}
                />
              </LearnScope>
            </div>
          )}

          {!startsHere && !heldGoals && (
            <div className="mt-7 flex flex-col items-stretch gap-3 sm:mt-9 sm:flex-row sm:items-center sm:gap-5">
              <PageStartMark />
              <PlanLinkStartBar>
                <Link className={getStartControlClassName()} href={getPlanLinkStartHref(planId)}>
                  {t({
                    description:
                      "Button under a study plan someone else shared: the reader gets a plan of their own for the same goal.",
                    message: "Start my own plan",
                  })}
                </Link>
              </PlanLinkStartBar>
            </div>
          )}
        </div>

        <PlanTopics>
          <ClientMessagesProvider scope="learn">
            <SharedPlanPath stages={outline.stages} />
          </ClientMessagesProvider>
        </PlanTopics>
      </PlanField>
    </PublicPage>
  );
}

function PlanLinkSkeleton() {
  return (
    <PublicPageSkeleton tone="sky">
      <PlanField className="flex-1">
        <div className="min-w-0">
          <PlanLabel />
          <Headline as="p" className="mt-5">
            <WordsSkeleton lines={["w-[82%]"]} />
          </Headline>
          <p className="text-readout sm:text-readout-public mt-6">
            <WordsSkeleton lines={["w-60"]} />
          </p>
          <p className="st-lead">
            <WordsSkeleton lines={["w-[94%]", "w-[58%]"]} phoneLines={["w-[88%]"]} />
          </p>
          <p className="st-lead">
            <WordsSkeleton lines={["w-[90%]", "w-[95%]", "w-[48%]"]} phoneLines={["w-[86%]"]} />
          </p>
          <div className="mt-7 flex max-w-sm flex-col sm:mt-9">
            <PlanLinkStartBar>
              <FieldSkeleton className="h-11 w-full rounded-xl" />
            </PlanLinkStartBar>
          </div>
        </div>

        <PlanTopics>
          {["w-3/5", "w-1/2", "w-2/3", "w-2/5", "w-3/4", "w-5/12"].map((line) => (
            <div className="flex h-11 items-center gap-4" key={line}>
              <FieldSkeleton className="size-9 rounded-full" />
              <span className="flex-1">
                <WordsSkeleton lines={[line]} />
              </span>
            </div>
          ))}
        </PlanTopics>
      </PlanField>
    </PublicPageSkeleton>
  );
}

export default function PlanLinkPage(props: Props) {
  return (
    <>
      <SafariBannerTag />
      <Suspense fallback={<PlanLinkSkeleton />}>
        <PlanLinkBody {...props} />
      </Suspense>
    </>
  );
}
