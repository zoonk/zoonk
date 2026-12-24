"use client";

import { usePageAsksForAccount } from "@zoonk/learn/_components/account-ask";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { buttonVariants } from "@zoonk/ui/components/button";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { LogInIcon, type LucideIcon, UserPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { CurrentPageLoginLink } from "../components/current-page-login-link";
import { usePathname } from "../i18n/navigation";
import { getLoginPath } from "../lib/auth/login-href";

/**
 * Until the first client navigation the document holds only the page on screen, so its own ask
 * can hide the button from the first paint, before that page has hydrated. After one, the router
 * keeps visited pages hidden in the document, and only the page's mounted ask counts.
 */
const FIRST_PAGE_ASKS_CLASS = "in-[body:has([data-account-ask])]:hidden";

function useHasNavigated(): boolean {
  const pathname = usePathname();
  const [firstPath, setFirstPath] = useState<string | null>(pathname);

  if (firstPath !== null && pathname !== firstPath) {
    setFirstPath(null);
  }

  return firstPath === null;
}

/** A page that already asks for an account in its own words (a gate, Reminders' email row) doesn't repeat the button in the bar. */
function useAskedClass(): string {
  const asked = usePageAsksForAccount();
  const navigated = useHasNavigated();

  return cn(asked && "hidden", !navigated && FIRST_PAGE_ASKS_CLASS);
}

export function SettingsAccountButton({ status }: { status: "guest" | "visitor" }) {
  const t = useExtracted();
  const askedClass = useAskedClass();
  const isHub = usePathname() === "/settings";
  const className = buttonVariants({ className: askedClass, size: "bar", variant: "outline" });

  // From `lg` the sidebar ends with its own "Log in".
  if (status === "visitor") {
    return (
      <CurrentPageLoginLink
        className={cn(className, "lg:hidden")}
        icon={<LogInIcon aria-hidden="true" />}
      >
        {t("Log in")}
      </CurrentPageLoginLink>
    );
  }

  return (
    <>
      <CurrentPageLoginLink
        className={buttonVariants({
          className: cn(askedClass, "max-md:hidden"),
          size: "bar",
          variant: "ghost",
        })}
      >
        {t("Log in")}
      </CurrentPageLoginLink>
      <CurrentPageLoginLink
        className={cn(className, isHub && "max-md:hidden")}
        icon={<UserPlusIcon aria-hidden="true" />}
      >
        {t("Create a free account")}
      </CurrentPageLoginLink>
    </>
  );
}

function AccountRow({ children, icon: Icon }: { children: React.ReactNode; icon: LucideIcon }) {
  const locale = useAppLocale();

  return (
    <DocumentLink
      className={cn(LIST_ROW_INTERACTIVE_CLASS, "min-h-14")}
      href={getLoginPath({ locale, next: "/settings" })}
    >
      <span className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center self-center rounded-full">
        <Icon aria-hidden="true" className="size-4" />
      </span>
      <ListRowContent>
        <ListRowTitle>{children}</ListRowTitle>
      </ListRowContent>
      <RowChevron />
    </DocumentLink>
  );
}

/** A guest's ways into an account on a phone, where an account holder's row with their name is. */
export function SettingsAccountRows() {
  const t = useExtracted();

  return (
    <ListGroup>
      <AccountRow icon={UserPlusIcon}>{t("Create a free account")}</AccountRow>
      <AccountRow icon={LogInIcon}>{t("Log in")}</AccountRow>
    </ListGroup>
  );
}
