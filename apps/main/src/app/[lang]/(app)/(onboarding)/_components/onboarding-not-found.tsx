import { PageNotFound } from "@/components/learn/page-not-found";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";

export function OnboardingNotFound() {
  return (
    <>
      <LearnPageBar back={{ href: "/today" }} root />
      <PageNotFound />
    </>
  );
}
