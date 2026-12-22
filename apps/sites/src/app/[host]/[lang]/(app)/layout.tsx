import { LoginBarLink } from "@zoonk/learner-web/components/login-bar-link";
import { LearnFrame } from "@zoonk/learner-web/frame/learn-frame";
import "@/app/learner.css";

/** One frame, so the sidebar and bars stay mounted and each page's prefetch carries just its own content. */
export default function AppLayout({ children }: LayoutProps<"/[host]/[lang]">) {
  return <LearnFrame visitor={{ bar: <LoginBarLink edge="end" /> }}>{children}</LearnFrame>;
}
