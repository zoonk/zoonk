import { LearnerClock } from "@zoonk/learner-web/components/learner/learner-clock";
import "@/app/learner.css";

export default function Layout({ children }: LayoutProps<"/[host]/[lang]/mind-maps/study">) {
  return <LearnerClock>{children}</LearnerClock>;
}
