import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { PageNotFound } from "@zoonk/learner-web/components/learn/page-not-found";

export function OnboardingNotFound() {
  return (
    <>
      <LearnPageBar back={{ href: "/today" }} root />
      <PageNotFound />
    </>
  );
}
