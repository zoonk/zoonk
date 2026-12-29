"use client";

import { useHasPlan } from "@/lib/use-has-plan";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { usePageNames } from "@zoonk/learn/shell/use-page-names";
import { UserAvatarMenu } from "@zoonk/learner-web/components/account/user-avatar-menu";
import { useLearnerSite } from "@zoonk/learner-web/components/learn/learner-site";
import { useCompanyPages } from "@zoonk/learner-web/frame/company-links";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { useLearnerSummary } from "@zoonk/learner-web/lib/learner/use-learner-summary";
import { getMenu } from "@zoonk/learner-web/lib/menu";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { LogInIcon, MenuIcon } from "lucide-react";
import { useExtracted } from "next-intl";

function useLoginHref() {
  return getLoginPath({ locale: useAppLocale(), next: "/learn" });
}

function useMenuPages() {
  const { learn } = usePageNames();
  const hasPlan = useHasPlan();
  const pages = useCompanyPages();

  return hasPlan ? [{ ...getMenu("learn"), label: learn, page: "learn" }, ...pages] : pages;
}

/** From a laptop up, a company's own pages and the way in sit in the header. */
export function SiteNavigation() {
  const t = useExtracted();
  const { company } = useLearnerSite();
  const signedIn = useLearnerSummary().status === "ready";
  const login = useLoginHref();
  const pages = useMenuPages();

  return (
    <nav aria-label={company?.name} className="hidden items-center gap-1 lg:flex">
      {pages.map(({ label, page, url }) => (
        <Link className={buttonVariants({ size: "sm", variant: "ghost" })} href={url} key={page}>
          {label}
        </Link>
      ))}
      <span className="ms-3 flex min-h-8 items-center">
        {signedIn ? (
          <UserAvatarMenu />
        ) : (
          <PendingLink className={buttonVariants({ size: "sm", variant: "outline" })} href={login}>
            {t("Log in")}
          </PendingLink>
        )}
      </span>
    </nav>
  );
}

/** On a phone the same places open from one menu. */
export function SiteMenu() {
  const t = useExtracted();
  const signedIn = useLearnerSummary().status === "ready";
  const login = useLoginHref();
  const pages = useMenuPages();

  return (
    <div className="flex items-center gap-2 lg:hidden">
      {signedIn && <UserAvatarMenu />}
      {(pages.length > 0 || !signedIn) && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button aria-label={t("Menu")} edge="end" size="icon-bar" variant="ghost" />}
          >
            <MenuIcon aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            {pages.map(({ icon: Icon, label, page, url }) => (
              <DropdownMenuItem key={page} render={<Link href={url} />}>
                <Icon aria-hidden="true" />
                {label}
              </DropdownMenuItem>
            ))}
            {!signedIn && (
              <>
                {pages.length > 0 && <DropdownMenuSeparator />}
                <DropdownMenuItem render={<PendingLink href={login} />}>
                  <LogInIcon aria-hidden="true" />
                  {t("Log in")}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
