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
import { Button } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { LanguageFlag } from "@zoonk/ui/components/language-flag";
import { cn } from "@zoonk/ui/lib/utils";
import {
  BookOpenIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  EllipsisIcon,
  FileTextIcon,
  type LucideIcon,
  MessagesSquareIcon,
  MicIcon,
  PaperclipIcon,
  SearchIcon,
  SunIcon,
  UsersIcon,
  XIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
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
  current,
  own = false,
  person,
}: {
  /** The page's main action, pinned under it. */
  action?: ReactNode;
  children: ReactNode;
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
            <CompanyMark className="size-7" {...FINCH_HOME} />
          )}
          <span className="truncate text-sm font-semibold">
            {own ? t("Your own Zoonk") : FINCH_HOME.name}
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
export function Head({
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
  icon?: LucideIcon;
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

export function SearchField({ children }: { children: string }) {
  return (
    <div className="border-input text-muted-foreground flex h-14 shrink-0 items-center gap-3 rounded-2xl border px-4 text-base">
      <SearchIcon aria-hidden="true" className="size-5 shrink-0" />
      {children}
    </div>
  );
}

/** One box, in plain words. `label` starts the sentence the person finishes. */
export function SayBox({
  example,
  file,
  go,
  label,
  typed,
}: {
  example?: string;
  file?: string;
  go?: string;
  label: string;
  typed?: string;
}) {
  const t = useExtracted("teamDemo");

  return (
    <div className="border-input bg-card flex w-full flex-col gap-4 rounded-2xl border p-4 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_12px_32px_-16px_rgb(0_0_0/0.18)]">
      <p className="min-h-14 text-lg leading-7 tracking-[-0.015em]">
        <span className="font-semibold">{label} </span>
        {typed ?? <span className="text-muted-foreground">{example}</span>}
      </p>
      <span className="flex items-center gap-2">
        {file ? (
          <span className="bg-muted flex h-9 min-w-0 items-center gap-2 rounded-lg px-3 text-sm font-medium">
            <FileTextIcon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
            <span className="truncate">{file}</span>
            <XIcon aria-hidden="true" className="text-muted-foreground size-3.5 shrink-0" />
          </span>
        ) : (
          <PaperclipIcon aria-hidden="true" className="text-muted-foreground m-2 size-5" />
        )}
        <span className="flex-1" />
        <MicIcon aria-hidden="true" className="text-muted-foreground m-2 size-5 shrink-0" />
        <Button className="shrink-0" size="lg">
          {go ?? t("Go")}
        </Button>
      </span>
    </div>
  );
}

/** The one thing to do now, on a page that is otherwise a list. */
export function NowCard({ action, children }: { action: string; children: ReactNode }) {
  return (
    <div className="ring-border flex flex-col gap-6 rounded-2xl p-5 ring-1 ring-inset">
      <div className="flex min-w-0 flex-col gap-3">{children}</div>
      <Button size="lg">{action}</Button>
    </div>
  );
}

/** A course's picture: our own art, or the flag of the language it teaches. */
export function CourseTile({ art, name }: { art: string; name: string }) {
  const flag = art.startsWith("flag:") ? art.slice("flag:".length) : null;

  return (
    <span className="bg-muted/70 flex aspect-[1.1/1] flex-col justify-between overflow-hidden rounded-2xl p-4">
      <span className="text-[15px] leading-5 font-semibold tracking-[-0.015em] text-balance">
        {name}
      </span>
      {flag ? (
        <LanguageFlag className="h-auto w-16 self-end" language={flag} />
      ) : (
        // oxlint-disable-next-line next/no-img-element -- A demo's picture, captured from this page.
        <img
          alt=""
          className="size-20 self-end object-contain"
          src={`/marketing/props/${art}.webp`}
        />
      )}
    </span>
  );
}
