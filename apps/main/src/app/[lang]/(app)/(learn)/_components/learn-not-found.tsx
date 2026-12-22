import { JourneyPageBar } from "@zoonk/learner-web/components/learn/journey-page-bar";
import { PageNotFound } from "@zoonk/learner-web/components/learn/page-not-found";

const PLAN_PAGE_BAR = <JourneyPageBar />;

export function LearnNotFound({ bar = PLAN_PAGE_BAR }: { bar?: React.ReactNode }) {
  return (
    <>
      {bar}
      <PageNotFound />
    </>
  );
}
