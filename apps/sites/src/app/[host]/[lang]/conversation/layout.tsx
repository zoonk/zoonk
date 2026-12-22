import { LearnerClock } from "@zoonk/learner-web/components/learner/learner-clock";

export default function Layout({ children }: LayoutProps<"/[host]/[lang]/conversation">) {
  return <LearnerClock>{children}</LearnerClock>;
}
