import { LoginBarLink } from "@zoonk/learner-web/components/login-bar-link";
import { cn } from "@zoonk/ui/lib/utils";
import { CoursesBarLink, PricingBarLink } from "./public-nav-links";

/** A bar short of room keeps "Log in" and lets these go. */
const NARROW_BAR_CLASS =
  "max-sm:group-data-title-away/page-bar:hidden @max-[20rem]/page-bar:hidden";

/** What someone without a session can use from a bar: the catalog, the prices and the way in. */
export function VisitorBarLinks({
  className,
  current,
}: {
  className?: string;
  current?: "courses";
}) {
  return (
    <div className={cn("flex items-center gap-1", className)}>
      <CoursesBarLink className={NARROW_BAR_CLASS} current={current === "courses"} />
      <PricingBarLink className={NARROW_BAR_CLASS} />
      <LoginBarLink
        className="@max-[20rem]/page-bar:shrink-0 @max-[20rem]/page-bar:gap-1 @max-[20rem]/page-bar:px-1"
        edge="end"
      />
    </div>
  );
}
