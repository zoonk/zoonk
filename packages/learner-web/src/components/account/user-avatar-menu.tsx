"use client";

import { DropdownMenu, DropdownMenuTrigger } from "@zoonk/ui/components/dropdown-menu";
import { useExtracted } from "next-intl";
import { LearnerAvatar } from "./user-avatar";
import { UserDropdownMenu } from "./user-dropdown-menu";

export function UserAvatarMenu({ publicBar = false }: { publicBar?: boolean }) {
  const t = useExtracted();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="focus-visible:border-ring focus-visible:ring-ring/50 held-pressed:ring-muted hit-area held-pressed:ring-4 relative size-7 shrink-0 rounded-full focus-visible:ring-[3px]">
        <LearnerAvatar />
        <span className="sr-only">{t("User menu")}</span>
      </DropdownMenuTrigger>

      <UserDropdownMenu publicBar={publicBar} />
    </DropdownMenu>
  );
}
