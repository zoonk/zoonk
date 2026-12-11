import { PlusPricingSkeleton, getPlusPricingMetadata } from "@/components/pricing/plus-pricing";
import { Page } from "@zoonk/learn/_components/page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { type Metadata } from "next";
import { Suspense } from "react";
import { SubscriptionPlans } from "./subscription-plans";

export async function generateMetadata(): Promise<Metadata> {
  return getPlusPricingMetadata();
}

/** Subscribers and everyone else see different pages, so the wait shows neither's headline. */
function SubscriptionSkeleton() {
  return (
    <Page aria-hidden="true">
      <Skeleton className="mx-1 h-9 w-64 max-w-full md:hidden" />
      <PlusPricingSkeleton />
    </Page>
  );
}

export default function Subscription({ searchParams }: PageProps<"/[lang]/subscription">) {
  return (
    <>
      <PageStyles file="[lang]/(app)/(settings)/subscription/page.tsx" />
      <Suspense fallback={<SubscriptionSkeleton />}>
        <SubscriptionPlans searchParams={searchParams} />
      </Suspense>
    </>
  );
}
