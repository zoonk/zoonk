"use client";

import { DemoLearnProvider } from "@/components/demo/demo-learn-provider";
import {
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageHeader, PageHeaderContent, PageTitle } from "@zoonk/learn/_components/page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { cn } from "@zoonk/ui/lib/utils";
import {
  BookOpenIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  EllipsisIcon,
  type LucideIcon,
  MessagesSquareIcon,
  SunIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { type ComponentType, type ReactNode } from "react";
import { Face, type Tab, Tabs } from "./brand-frame";

/** The one company in these pictures. It and everybody in it are made up. */
export const FINCH_HOME = { color: "#1f6b52", name: "Finch Home" };

export const LEO = { name: "Leo Martins", role: "lead" } as const;
export const MAYA = { name: "Maya Torres", role: "runs" } as const;
export const NINA = { name: "Nina Park", role: "learns" } as const;
export const NOAH = { name: "Noah Fischer", role: "learns" } as const;
/** Whoever owns the company is the one who sees its bill. */
export const VICTOR = { name: "Victor Hale", role: "runs" } as const;

type PlaceId = "courses" | "more" | "people" | "practice" | "team" | "today";
type Role = "lead" | "learns" | "runs";
type Person = { name: string; role: Role };

const PLACES: Record<Role, readonly PlaceId[]> = {
  lead: ["today", "courses", "practice", "team"],
  learns: ["today", "courses", "practice"],
  runs: ["today", "people", "courses", "practice", "more"],
};

function usePlaces({ current, role }: { current: PlaceId; role: Role }): Tab[] {
  const t = useExtracted("teamDemo");

  const all: Record<PlaceId, { icon: LucideIcon; label: string }> = {
    courses: { icon: BookOpenIcon, label: t("Courses") },
    more: { icon: EllipsisIcon, label: t("More") },
    people: { icon: UsersIcon, label: t("People") },
    practice: { icon: MessagesSquareIcon, label: t("Practice") },
    team: { icon: UsersIcon, label: t("My team") },
    today: { icon: SunIcon, label: t("Today") },
  };

  return PLACES[role].map((id) => ({ ...all[id], current: id === current }));
}

/** A screen a phone tall, whose capture is all of it. */
export function TeamScreen({ children }: { children: ReactNode }) {
  return (
    <DemoLearnProvider>
      <div
        className="bg-background text-foreground flex h-dvh flex-col overflow-hidden [--page-bottom:0px] [--page-gutter:--spacing(4)]"
        data-slot="demo-content"
      >
        {children}
      </div>
    </DemoLearnProvider>
  );
}

/** A signed-in page on a phone, with its tabs or, in their place, its one action. */
export function TeamPage({
  action,
  children,
  company = FINCH_HOME,
  current,
  own = false,
  person,
}: {
  /** The page's main action, pinned under it. */
  action?: ReactNode;
  children: ReactNode;
  company?: { color: string; name: string };
  current: PlaceId;
  /** The person's own space, where no company is. */
  own?: boolean;
  person: Person;
}) {
  const t = useExtracted("teamDemo");
  const tabs = usePlaces({ current, role: person.role });

  return (
    <TeamScreen>
      <header className="flex h-14 shrink-0 items-center justify-between px-4">
        <span className="flex min-w-0 items-center gap-2.5">
          {own ? (
            <Face className="size-7 text-[10px]" name={person.name} />
          ) : (
            <CompanyMark className="size-7" {...company} />
          )}
          <span className="truncate text-sm font-semibold">
            {own ? t("Your own Zoonk") : company.name}
          </span>
          <ChevronDownIcon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
        </span>
        {!own && <Face name={person.name} />}
      </header>
      <main className="flex min-h-0 flex-1 flex-col gap-8 overflow-hidden px-4 pt-2">
        {children}
      </main>
      {action ? (
        <div className="bg-background relative z-10 shrink-0 px-4">
          <BottomBar>
            <BottomBarActions>{action}</BottomBarActions>
          </BottomBar>
        </div>
      ) : (
        <Tabs tabs={tabs} />
      )}
    </TeamScreen>
  );
}

/** A page's title. One opened from another has the way back over it, and its own action beside. */
export function PageHead({
  back,
  children,
  end,
}: {
  back?: string;
  children: ReactNode;
  end?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      {back && (
        <span className="flex min-h-9 items-center justify-between gap-4">
          <span className="text-muted-foreground -ml-1.5 flex items-center gap-0.5 text-sm font-medium">
            <ChevronLeftIcon aria-hidden="true" className="size-4" />
            {back}
          </span>
          {end}
        </span>
      )}
      <PageHeader className="items-center">
        <PageHeaderContent>
          <PageTitle>{children}</PageTitle>
        </PageHeaderContent>
      </PageHeader>
    </div>
  );
}

export type RowIcon = ComponentType<{ className?: string }>;

export function Row({
  children,
  current,
  end,
  face,
  icon: Icon,
  lead,
  sub,
  tail,
}: {
  children: ReactNode;
  current?: boolean;
  end?: ReactNode;
  face?: string;
  icon?: RowIcon;
  lead?: ReactNode;
  sub?: string;
  /** In place of the chevron; `null` for a row that opens nothing. */
  tail?: ReactNode;
}) {
  const content = (
    <>
      {lead}
      {face && (
        <ListRowLeading>
          <Face name={face} />
        </ListRowLeading>
      )}
      {Icon && (
        <ListRowIcon>
          <Icon aria-hidden="true" />
        </ListRowIcon>
      )}
      <ListRowContent className={face || sub ? "py-2.5" : undefined}>
        <ListRowTitle>{children}</ListRowTitle>
        {sub && <ListRowDescription>{sub}</ListRowDescription>}
      </ListRowContent>
      {end !== undefined && <ListRowTrailing>{end}</ListRowTrailing>}
    </>
  );

  return tail === null ? (
    <ListRow>{content}</ListRow>
  ) : (
    <ListRowLink current={current} end={tail} href="#">
      {content}
    </ListRowLink>
  );
}

/** Done, or still open. */
export function Mark({ done = false }: { done?: boolean }) {
  return done ? (
    <span className="bg-success flex size-5 shrink-0 items-center justify-center self-center rounded-full text-white">
      <CheckIcon aria-hidden="true" className="size-3" strokeWidth={3.5} />
    </span>
  ) : (
    <span className="ring-input block size-5 shrink-0 self-center rounded-full ring-[1.5px] ring-inset" />
  );
}

export function Chip({
  children,
  icon: Icon,
  on = false,
}: {
  children: ReactNode;
  icon?: LucideIcon;
  on?: boolean;
}) {
  return (
    <span
      className={cn(
        "border-input flex h-10 items-center gap-2 rounded-lg border px-3.5 text-sm font-medium whitespace-nowrap",
        on && "bg-muted border-foreground ring-foreground ring-1 ring-inset",
      )}
    >
      {Icon && <Icon aria-hidden="true" className="text-muted-foreground size-4" />}
      {children}
    </span>
  );
}
