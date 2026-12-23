import { LearnerClock } from "@zoonk/learner-web/components/learner/learner-clock";
import "@/app/learner.css";

export default function Layout({ children }: LayoutProps<"/[host]/[lang]/mistakes/practice">) {
  return <LearnerClock>{children}</LearnerClock>;
}
