"use client";

import { useHasPlan } from "@/lib/use-has-plan";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { usePageNames } from "@zoonk/learn/shell/use-page-names";
import { UserAvatarMenu } from "@zoonk/learner-web/components/account/user-avatar-menu";
import { useLearnerSite } from "@zoonk/learner-web/components/learn/learner-site";
import { useCompanyPages } from "@zoonk/learner-web/frame/company-links";
import { Link, usePathname } from "@zoonk/learner-web/i18n/navigation";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { useLearnerSummary } from "@zoonk/learner-web/lib/learner/use-learner-summary";
import { getMenu } from "@zoonk/learner-web/lib/menu";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { TAB_CLASS } from "@zoonk/ui/components/tab-class";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { MenuIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The page someone is in, by the first part of its address. The home is the courses. */
const COURSE_PATHS = new Set(["", "courses", "start", "topics"]);

/** Its courses first; someone's own day comes last, since it's known only once they are. */
function useMenuPages() {
  const t = useExtracted();
  const { learn } = usePageNames();
  const hasPlan = useHasPlan();
  const [, first = ""] = usePathname().split("/");

  const pages = [
    { ...getMenu("courses"), label: t("Courses"), page: "courses", url: "/" },
    ...useCompanyPages(),
    ...(hasPlan ? [{ ...getMenu("learn"), label: learn, page: "learn" }] : []),
  ];

  return pages.map((item) => ({
    ...item,
    isCurrent: item.page === "courses" ? COURSE_PATHS.has(first) : item.page === first,
  }));
}

/** On a phone the same places open from one menu. */
function SiteMenu() {
  const t = useExtracted();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            aria-label={t("Menu")}
            className="lg:hidden"
            edge="end"
            size="icon-bar"
            variant="ghost"
          />
        }
      >
        <MenuIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {useMenuPages().map(({ icon: Icon, isCurrent, label, page, url }) => (
          <DropdownMenuItem
            aria-current={isCurrent ? "page" : undefined}
            key={page}
            render={<Link href={url} />}
          >
            <Icon aria-hidden="true" />
            {label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A company's own pages and the way in, at the end of its bar. */
export function SiteNavigation() {
  const t = useExtracted();
  const { company } = useLearnerSite();
  const signedIn = useLearnerSummary().status === "ready";
  const login = getLoginPath({ locale: useAppLocale(), next: "/learn" });

  return (
    <>
      <nav aria-label={company?.name} className="hidden min-w-0 items-center gap-0.5 lg:flex">
        {useMenuPages().map(({ isCurrent, label, page, url }) => (
          <Link
            aria-current={isCurrent ? "page" : undefined}
            className={TAB_CLASS}
            href={url}
            key={page}
          >
            {label}
          </Link>
        ))}
      </nav>
      <div className="ms-auto flex min-h-8 shrink-0 items-center gap-2">
        {signedIn ? (
          <UserAvatarMenu />
        ) : (
          <PendingLink className={buttonVariants({ size: "sm", variant: "outline" })} href={login}>
            {t("Log in")}
          </PendingLink>
        )}
        <SiteMenu />
      </div>
    </>
  );
}
