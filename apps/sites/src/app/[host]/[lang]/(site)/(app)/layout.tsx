import { PrivateBar } from "@/components/private-bar";
import { getVisitedSite } from "@zoonk/core/brands/sites/get-visited-site";
import { isPrivateSite } from "@zoonk/core/brands/sites/private-site";
import { LoginBarLink } from "@zoonk/learner-web/components/login-bar-link";
import { LearnFrame } from "@zoonk/learner-web/frame/learn-frame";
import "@/app/learner.css";

/** A team trying its own academy keeps the way back and the way on, whatever page it's on. */
async function TeamBar() {
  const site = await getVisitedSite();
  return site && isPrivateSite(site) ? <PrivateBar over="frame" /> : null;
}

/** One frame, so the sidebar and bars stay mounted and each page's prefetch carries just its own content. */
export default function AppLayout({ children }: LayoutProps<"/[host]/[lang]">) {
  return (
    <LearnFrame bar={<TeamBar />} visitor={{ bar: <LoginBarLink edge="end" /> }}>
      {children}
    </LearnFrame>
  );
}
