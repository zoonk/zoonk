import { LearnerClock } from "@zoonk/learner-web/components/learner/learner-clock";
import "@/app/learner.css";

/** The team's pages that fill the screen, outside the dashboard's frame. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <LearnerClock>{children}</LearnerClock>;
}
