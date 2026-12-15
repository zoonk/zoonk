import { PageNotFound } from "@/components/public/not-found-message";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";

export function OnboardingNotFound() {
  return (
    <>
      <LearnPageBar back={{ href: "/today" }} root />
      <PageNotFound />
    </>
  );
}
