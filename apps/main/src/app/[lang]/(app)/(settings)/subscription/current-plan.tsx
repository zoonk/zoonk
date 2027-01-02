import { PLAN_CARD_CLASS, PLAN_NAME_ROW_CLASS } from "@/components/pricing/plan-includes";
import { PLUS_BENEFIT_COUNT, PlusBenefits } from "@/components/pricing/plus-benefits";
import { type getWebPlusSubscription } from "@zoonk/core/subscriptions/get-web-plus-subscription";
import { type Subscription } from "@zoonk/db";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { Page } from "@zoonk/learn/_components/page";
import { SheetRow } from "@zoonk/learn/_components/sheet-row";
import { SURFACE_CLASS } from "@zoonk/learn/_components/surface";
import { PaidByNote } from "@zoonk/learn/onboarding/paid-by-note";
import { SectionPageHeader } from "@zoonk/learner-web/components/learn/section-page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { cn } from "@zoonk/ui/lib/utils";
import { isWebManagedSubscriptionProvider } from "@zoonk/utils/subscription";
import { CircleAlertIcon, CircleCheckIcon, CirclePauseIcon, ListChecksIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { CancelPlusButton } from "./cancel-plus-button";
import { KeepPlusButton } from "./keep-plus-button";
import { type PlanDateKind, PlanDateReadout } from "./plan-date-line";
import { ManagedSourceRow, WebsiteRow } from "./plan-source-row";

const PLUS_TITLE_ID = "current-plus";

type WebSubscription = Extract<
  NonNullable<Awaited<ReturnType<typeof getWebPlusSubscription>>>,
  { status: "ready" }
>;

type WebSubscriptionResult = Awaited<ReturnType<typeof getWebPlusSubscription>>;

type PlanState = "active" | "ending" | "unpaid";

type PlanDate = { kind: PlanDateKind; moment: Date } | null;

function getStoreDate(subscription: Subscription): PlanDate {
  const endingAt =
    subscription.cancelAt ?? (subscription.cancelAtPeriodEnd ? subscription.periodEnd : null);

  if (endingAt) {
    return { kind: "ends", moment: endingAt };
  }

  if (!subscription.periodEnd) {
    return null;
  }

  // Nobody pays for a Plus that Zoonk added, so it has an end, not a renewal.
  const kind =
    subscription.provider === "apple" || subscription.provider === "google" ? "renews" : "until";

  return { kind, moment: subscription.periodEnd };
}

function getWebDate(web: WebSubscription | null): PlanDate {
  if (!web?.periodEnd || web.state === "unpaid") {
    return null;
  }

  return { kind: web.state === "ending" ? "ends" : "renews", moment: web.periodEnd };
}

function getPlanState({
  isWebsite,
  subscription,
  web,
}: {
  isWebsite: boolean;
  subscription: Subscription;
  web: WebSubscription | null;
}): PlanState {
  if (isWebsite) {
    return web?.state === "ending" || web?.state === "unpaid" ? web.state : "active";
  }

  return subscription.cancelAt || subscription.cancelAtPeriodEnd ? "ending" : "active";
}

/** Active quietly in ink, as the Plus mark is; ending or unpaid in amber, which asks for a look. */
async function PlanStatus({ state }: { state: PlanState }) {
  const t = await getExtracted();

  const marks: Record<PlanState, { icon: React.ReactNode; label: string }> = {
    active: { icon: <CircleCheckIcon aria-hidden="true" />, label: t("Active") },
    ending: { icon: <CirclePauseIcon aria-hidden="true" />, label: t("Ending") },
    unpaid: {
      icon: <CircleAlertIcon aria-hidden="true" />,
      label: t({
        description:
          "Beside Plus on the subscription page when the last renewal payment didn't go through.",
        message: "Payment failed",
      }),
    },
  };

  return (
    <span
      className={cn(
        "flex items-center gap-1.5 text-sm font-medium [&_svg]:size-4",
        state === "active" ? "text-foreground" : "text-warning-text",
      )}
    >
      {marks[state].icon}
      {marks[state].label}
    </span>
  );
}

async function WebAction({ planEnding, web }: { planEnding: boolean; web: WebSubscription }) {
  const t = await getExtracted();

  if (web.state === "ending") {
    // While all of Plus is ending, Keep Plus is the page's one action, in the bar.
    return planEnding ? (
      <span className="text-muted-foreground font-mono text-sm">
        {t({
          description:
            "At the end of the “Through the website” row on the subscription page, once the learner canceled Plus and it runs to its end date.",
          message: "Canceled",
        })}
      </span>
    ) : (
      <KeepPlusButton place="row" />
    );
  }

  return (
    <CancelPlusButton
      endsNow={web.state === "unpaid"}
      paidUntil={web.periodEnd ?? undefined}
      size="default"
    />
  );
}

async function PlusSection({ children, state }: { children: React.ReactNode; state: PlanState }) {
  const t = await getExtracted();

  return (
    <section
      aria-labelledby={PLUS_TITLE_ID}
      className={cn(SURFACE_CLASS, PLAN_CARD_CLASS, "gap-5")}
    >
      <div className={PLAN_NAME_ROW_CLASS}>
        <h2 className="text-section" id={PLUS_TITLE_ID}>
          {t("Plus")}
        </h2>
        <PlanStatus state={state} />
      </div>

      {children}
    </section>
  );
}

async function IncludedRow() {
  const t = await getExtracted();

  return (
    <ListGroup>
      <SheetRow
        icon={<ListChecksIcon aria-hidden="true" />}
        title={t("What’s included")}
        trailing={PLUS_BENEFIT_COUNT}
      >
        <PlusBenefits summaryAs="section" />
      </SheetRow>
    </ListGroup>
  );
}

/** Plus somebody's company pays for, which isn't theirs to buy, change or cancel. */
export async function CoveredPlan({ company }: { company: string }) {
  const t = await getExtracted();

  return (
    <Page measure="column">
      <SectionPageHeader title={t("Subscription")} />

      <div className="flex w-full flex-col gap-6">
        <PlusSection state="active">
          <PaidByNote company={company} />
        </PlusSection>
        <IncludedRow />
      </div>
    </Page>
  );
}

export async function CurrentPlan({
  subscription,
  webSubscription,
}: {
  subscription: Subscription;
  webSubscription: WebSubscriptionResult;
}) {
  const t = await getExtracted();
  const web = webSubscription?.status === "ready" ? webSubscription : null;
  const isWebsite = isWebManagedSubscriptionProvider(subscription.provider);
  const date = isWebsite ? getWebDate(web) : getStoreDate(subscription);

  const state = getPlanState({ isWebsite, subscription, web });

  const keepInBar = state === "ending" && web?.state === "ending";

  return (
    <Page measure={keepInBar ? undefined : "column"}>
      <SectionPageHeader title={t("Subscription")} />

      <div className="flex w-full flex-col gap-6">
        <PlusSection state={state}>
          {date && <PlanDateReadout kind={date.kind} moment={date.moment} />}
        </PlusSection>

        {subscription.provider !== "stripe" && (
          <ManagedSourceRow provider={subscription.provider} />
        )}
        {web && (
          <WebsiteRow
            action={<WebAction planEnding={state === "ending"} web={web} />}
            status={!isWebsite && web.state === "unpaid" && <PlanStatus state="unpaid" />}
          />
        )}

        <IncludedRow />
      </div>

      {keepInBar && (
        <BottomBar>
          <BottomBarActions>
            <KeepPlusButton />
          </BottomBarActions>
        </BottomBar>
      )}
    </Page>
  );
}
