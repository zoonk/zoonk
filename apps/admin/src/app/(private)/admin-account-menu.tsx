"use client";

import { Link } from "@/components/link";
import { buildAdminHref } from "@/lib/admin-href";
import { logout } from "@zoonk/auth/client";
import { Avatar, AvatarFallback, AvatarImage } from "@zoonk/ui/components/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { SIDEBAR_ACCOUNT_CLASS } from "@zoonk/ui/components/sidebar";
import { SidebarTooltip } from "@zoonk/ui/components/sidebar-toggle";
import { firstCharacter } from "@zoonk/ui/lib/first-character";
import { LogOutIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { CLI_LOGINS_PAGE } from "./admin-navigation";

export type AdminAccount = { email: string; image: string | null; name: string };

export function AdminAccountMenu({ account }: { account: AdminAccount }) {
  const pathname = usePathname();
  const name = account.name || account.email;
  const CliLoginsIcon = CLI_LOGINS_PAGE.icon;

  const cliLoginsHref = buildAdminHref({
    params: { from: pathname === CLI_LOGINS_PAGE.url ? undefined : pathname },
    path: CLI_LOGINS_PAGE.url,
  });

  return (
    <DropdownMenu>
      <SidebarTooltip label={name}>
        <DropdownMenuTrigger className={SIDEBAR_ACCOUNT_CLASS}>
          <Avatar aria-hidden="true" className="size-6">
            <AvatarImage src={account.image ?? undefined} />
            <AvatarFallback>{firstCharacter(name)}</AvatarFallback>
          </Avatar>
          <span className="min-w-0 flex-1 truncate">{name}</span>
        </DropdownMenuTrigger>
      </SidebarTooltip>

      <DropdownMenuContent
        align="start"
        className="w-max max-w-[min(24rem,var(--available-width))]"
        collisionPadding={12}
        side="top"
      >
        <p className="text-muted-foreground px-3 py-2.5 text-xs wrap-anywhere">{account.email}</p>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href={cliLoginsHref} />}>
          <CliLoginsIcon aria-hidden="true" />
          {CLI_LOGINS_PAGE.label}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => void logout()}>
          <LogOutIcon aria-hidden="true" />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
