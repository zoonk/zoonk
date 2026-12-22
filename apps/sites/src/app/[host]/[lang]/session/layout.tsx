import { LearnerClock } from "@zoonk/learner-web/components/learner/learner-clock";

export default function Layout({ children }: LayoutProps<"/[host]/[lang]/session">) {
  return <LearnerClock>{children}</LearnerClock>;
}
