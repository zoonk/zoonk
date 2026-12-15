import { JourneyPageBar } from "@/components/learn/journey-page-bar";
import { PageNotFound } from "@/components/public/not-found-message";

const PLAN_PAGE_BAR = <JourneyPageBar />;

export function LearnNotFound({ bar = PLAN_PAGE_BAR }: { bar?: React.ReactNode }) {
  return (
    <>
      {bar}
      <PageNotFound />
    </>
  );
}
