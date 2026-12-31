"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { type ReactNode } from "react";
import { PROFILE_CARD_LINK_CLASS, PROFILE_CARD_TITLE_CLASS } from "../company/course-card";
import { Link } from "../i18n/navigation";
import { VerifiedMark } from "../profile/verified-mark";

export const BRAND_GRID_CLASS = "grid items-center gap-x-10 gap-y-7 sm:grid-cols-2 xl:grid-cols-3";

export const BRAND_MARK_CLASS = "size-12";

export function BrandCard({
  end,
  href,
  isVerified = false,
  line,
  mark,
  name,
  onClick,
}: {
  end?: ReactNode;
  href: string;
  isVerified?: boolean;
  line: string | null;
  mark: ReactNode;
  name: string;
  onClick?: () => void;
}) {
  return (
    <Link
      className={cn(PROFILE_CARD_LINK_CLASS, "items-center gap-4")}
      href={href}
      onClick={onClick}
    >
      {mark}
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className={PROFILE_CARD_TITLE_CLASS}>{name}</span>
          {isVerified && <VerifiedMark className="size-4" />}
          {end}
        </span>
        {line && (
          <span className="text-muted-foreground text-compact line-clamp-2 text-pretty">
            {line}
          </span>
        )}
      </span>
    </Link>
  );
}
