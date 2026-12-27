import { AdminSection } from "@/components/admin-section";
import { StateMark } from "@/components/state-mark";
import { getUser } from "@/data/users/get-user";
import { getUserSubscriptions } from "@/data/users/get-user-subscriptions";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDate } from "@/lib/format";
import { getLearnerLabel } from "@/lib/learner-label";
import {
  getPlanLabel,
  getSubscriptionBilledBy,
  getSubscriptionStatusLabel,
  getSubscriptionStore,
} from "@/lib/subscription";
import { FactSegments } from "@zoonk/learn/_components/task-meta";
import { CreditCardIcon } from "lucide-react";
import { ChangePlanButton } from "./change-plan-button";

type UserSubscriptions = Awaited<ReturnType<typeof getUserSubscriptions>>;
type Subscription = NonNullable<UserSubscriptions["active"]>;

/** Better Auth schedules a cancellation by timestamp or at the period end, so both count. */
function getCancellationDate(subscription: Subscription) {
  if (!subscription.cancelAt && !subscription.cancelAtPeriodEnd) {
    return null;
  }

  return subscription.cancelAt ?? subscription.periodEnd;
}

function StoreLines({ subscription }: { subscription: Subscription }) {
  const store = getSubscriptionStore(subscription.provider);

  return (
    <>
      {store ? <span>Change it in {store.where}.</span> : null}
      {subscription.stripeCustomerId ? (
        <span className="font-mono text-xs">{subscription.stripeCustomerId}</span>
      ) : null}
    </>
  );
}

/** A renewal the store couldn't charge: they lost the plan, and the store may still collect it. */
async function UnpaidFacts({ subscription }: { subscription: Subscription }) {
  const timeZone = await getAdminTimeZone();
  const { periodStart, plan, status } = subscription;

  return (
    <>
      <StateMark state={status ?? "unpaid"}>
        {getSubscriptionStatusLabel(status)}: {getPlanLabel(plan)}
      </StateMark>
      <FactSegments
        facts={[
          getSubscriptionBilledBy(subscription),
          periodStart && `Unpaid since ${formatDate(periodStart, { timeZone })}`,
        ]}
      />
      <StoreLines subscription={subscription} />
    </>
  );
}

async function LapsedFacts({ subscription }: { subscription: Subscription }) {
  const timeZone = await getAdminTimeZone();
  const { endedAt, periodEnd, plan, provider } = subscription;
  const ended = endedAt ?? periodEnd;
  const store = getSubscriptionStore(provider);

  return (
    <span>
      {getPlanLabel(plan)}
      {store ? ` from ${store.name}` : ""} ended
      {ended ? ` ${formatDate(ended, { timeZone })}` : ""}
    </span>
  );
}

async function ActiveFacts({ subscription }: { subscription: Subscription }) {
  const timeZone = await getAdminTimeZone();
  const cancels = getCancellationDate(subscription);
  const store = getSubscriptionStore(subscription.provider);

  const facts = [
    getSubscriptionBilledBy(subscription),
    subscription.periodStart && `Since ${formatDate(subscription.periodStart, { timeZone })}`,
    !cancels &&
      subscription.periodEnd &&
      `${store ? "Renews" : "Ends"} ${formatDate(subscription.periodEnd, { timeZone })}`,
  ];

  return (
    <>
      <FactSegments facts={facts} />
      {cancels ? (
        <StateMark state="canceled" tone="attention">
          Cancels {formatDate(cancels, { timeZone })}
        </StateMark>
      ) : null}
      <StoreLines subscription={subscription} />
    </>
  );
}

/** What they pay for, in a few lines: the plan, who bills it and until when. */
export async function UserSubscription({ userId }: { userId: string }) {
  const timeZone = await getAdminTimeZone();

  const [user, { active, canceled, incomplete, lapsed, unpaid }] = await Promise.all([
    getUser(userId),
    getUserSubscriptions(userId),
  ]);

  if (!user) {
    return null;
  }

  const billed = active ?? unpaid;
  const store = billed ? getSubscriptionStore(billed.provider) : null;

  return (
    <AdminSection
      action={
        store ? null : (
          <ChangePlanButton
            hasPlus={Boolean(active)}
            userId={userId}
            userName={getLearnerLabel(user)}
          />
        )
      }
      title="Subscription"
    >
      <div className="flex items-start gap-2.5">
        <CreditCardIcon
          aria-hidden="true"
          className="text-muted-foreground mt-0.5 size-4 shrink-0"
        />
        <div className="text-muted-foreground text-compact flex min-w-0 flex-col gap-1">
          <span className="text-foreground flex flex-wrap items-center gap-x-3 text-sm font-medium">
            {getPlanLabel(active?.plan)}
            {active && active.status !== "active" ? (
              <StateMark className="font-normal" state={active.status ?? "incomplete"}>
                {getSubscriptionStatusLabel(active.status)}
              </StateMark>
            ) : null}
          </span>

          {active ? <ActiveFacts subscription={active} /> : null}
          {unpaid ? <UnpaidFacts subscription={unpaid} /> : null}
          {lapsed ? <LapsedFacts subscription={lapsed} /> : null}

          {incomplete ? (
            <span>Unfinished checkout: {getPlanLabel(incomplete.plan)}, started and not paid</span>
          ) : null}

          {canceled ? (
            <span>
              Last canceled: {getPlanLabel(canceled.plan)}
              {canceled.canceledAt ? `, ${formatDate(canceled.canceledAt, { timeZone })}` : ""}
            </span>
          ) : null}

          {active || canceled || incomplete || lapsed || unpaid ? null : (
            <span>They never had a subscription.</span>
          )}
        </div>
      </div>
    </AdminSection>
  );
}
