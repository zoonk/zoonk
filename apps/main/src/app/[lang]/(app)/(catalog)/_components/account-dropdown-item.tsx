"use client";

import { logout } from "@/lib/logout";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { LogInIcon, LogOutIcon, UserPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";

export function AccountDropdownItem({ status }: { status: "account" | "guest" | "visitor" }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const loginHref = getPathname({ href: "/login", locale });

  if (status === "visitor") {
    return (
      <DropdownMenuItem
        closeOnClick={false}
        render={<PendingLink href={loginHref} icon={<LogInIcon aria-hidden="true" />} />}
      >
        {t("Log in")}
      </DropdownMenuItem>
    );
  }

  if (status === "guest") {
    return (
      <>
        <DropdownMenuItem
          closeOnClick={false}
          render={<PendingLink href={loginHref} icon={<UserPlusIcon aria-hidden="true" />} />}
        >
          {t("Create a free account")}
        </DropdownMenuItem>
        <DropdownMenuItem
          closeOnClick={false}
          render={<PendingLink href={loginHref} icon={<LogInIcon aria-hidden="true" />} />}
        >
          {t("Log in")}
        </DropdownMenuItem>
      </>
    );
  }

  return (
    <DropdownMenuItem onClick={() => void logout()}>
      <LogOutIcon aria-hidden="true" />
      {t("Log out")}
    </DropdownMenuItem>
  );
}
