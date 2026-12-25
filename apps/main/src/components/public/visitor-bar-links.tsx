import { LoginBarLink } from "@zoonk/learner-web/components/login-bar-link";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";

/** A bar short of room keeps "Log in" and lets these go. */
const NAV_LINK_CLASS = cn(
  buttonVariants({ size: "bar", variant: "ghost" }),
  "text-muted-foreground hover:text-foreground picked:forced-fill px-3 max-sm:group-data-title-away/page-bar:hidden @max-[20rem]/page-bar:hidden",
);

/** What someone without a session can use from a bar: the catalog, the prices and the way in. */
export async function VisitorBarLinks() {
  const t = await getExtracted();

  return (
    <div className="flex items-center gap-1">
      <Link className={NAV_LINK_CLASS} href="/courses">
        {t("Courses")}
      </Link>
      <Link className={NAV_LINK_CLASS} href="/pricing">
        {t("Pricing")}
      </Link>
      <LoginBarLink
        className="@max-[20rem]/page-bar:shrink-0 @max-[20rem]/page-bar:gap-1 @max-[20rem]/page-bar:px-1"
        edge="end"
      />
    </div>
  );
}
