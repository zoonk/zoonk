import { PageNotFound } from "../components/learn/page-not-found";
import { StagesPageBar } from "../components/learn/stages-page-bar";

const PLAN_PAGE_BAR = <StagesPageBar />;

export function LearnNotFound({ bar = PLAN_PAGE_BAR }: { bar?: React.ReactNode }) {
  return (
    <>
      {bar}
      <PageNotFound />
    </>
  );
}
