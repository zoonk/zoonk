"use client";

import { Buddy } from "@zoonk/ui/components/buddy";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { SIDEBAR_ACCOUNT_CLASS } from "@zoonk/ui/components/sidebar";
import { SidebarTooltip } from "@zoonk/ui/components/sidebar-toggle";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { type BuddyKind } from "@zoonk/utils/buddy";
import { LogOutIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PersonFace } from "../_components/person-face";

type AccountProps = {
  children?: React.ReactNode;
  onLogout: () => void;
  person: Person;
};

type Person = {
  /** A student's own, which is their face in their own app. */
  buddy?: { kind: BuddyKind } | null;
  /** A child has none. */
  email: string | null;
  /** With an `id`, they wear the face people know them by here. */
  id?: string;
  image?: string | null;
  name: string;
};

const FACE_SIZE = { default: 32, sm: 24 } as const;

function AccountFace({
  person: { buddy, id, image, name },
  size = "sm",
}: {
  person: Person;
  size?: keyof typeof FACE_SIZE;
}) {
  if (buddy) {
    return (
      <Buddy
        beltColor="black"
        className={cn(size === "sm" ? "size-6" : "size-8")}
        energy={null}
        kind={buddy.kind}
        view="face"
      />
    );
  }

  return id ? (
    <PersonFace isNamed person={{ id, image, name }} size={FACE_SIZE[size]} />
  ) : (
    <PersonAvatar person={{ image, name }} size={size} />
  );
}

function AccountMenu({
  align,
  children,
  onLogout,
  person,
  side,
}: AccountProps & { align: "end" | "start"; side: "bottom" | "top" }) {
  const t = useExtracted();

  return (
    <DropdownMenuContent align={align} className="w-64" side={side}>
      <div className="flex items-center gap-2.5 px-3 py-2">
        <AccountFace person={person} size="default" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium">{person.name}</span>
          {person.email && person.email !== person.name && (
            <span className="text-muted-foreground text-xs wrap-anywhere">{person.email}</span>
          )}
        </span>
      </div>
      <DropdownMenuSeparator />
      {children}
      <DropdownMenuItem onClick={onLogout}>
        <LogOutIcon aria-hidden="true" />
        {t("Log out")}
      </DropdownMenuItem>
    </DropdownMenuContent>
  );
}

export function PlaceSideAccount({ children, onLogout, person }: AccountProps) {
  return (
    <DropdownMenu>
      <SidebarTooltip label={person.name}>
        <DropdownMenuTrigger className={SIDEBAR_ACCOUNT_CLASS}>
          <AccountFace person={person} />
          <span className="min-w-0 flex-1 truncate">{person.name}</span>
        </DropdownMenuTrigger>
      </SidebarTooltip>
      <AccountMenu align="start" onLogout={onLogout} person={person} side="top">
        {children}
      </AccountMenu>
    </DropdownMenu>
  );
}

export function PlaceSideAccountSkeleton() {
  return (
    <div aria-hidden="true" className="flex h-11 items-center gap-1.5 px-1">
      <Skeleton className="size-6 shrink-0 rounded-full" />
      <Skeleton className="sidebar-collapsed:hidden h-3 w-24 rounded-sm" />
    </div>
  );
}

export function PlaceBarAccount({ children, onLogout, person }: AccountProps) {
  const t = useExtracted();

  return (
    <DropdownMenu>
      {/* As tall as a button beside it, with the ring of focus around the face. */}
      <DropdownMenuTrigger className="group/face hit-area relative grid h-(--control-height) place-items-center outline-none">
        <span className="group-focus-visible/face:ring-ring/50 rounded-full group-focus-visible/face:ring-[3px]">
          <AccountFace person={person} size="default" />
        </span>
        <span className="sr-only">{t("{name}, account", { name: person.name })}</span>
      </DropdownMenuTrigger>
      <AccountMenu align="end" onLogout={onLogout} person={person} side="bottom">
        {children}
      </AccountMenu>
    </DropdownMenu>
  );
}

export function PlaceBarAccountSkeleton() {
  return <Skeleton aria-hidden="true" className="size-8 rounded-full" />;
}
