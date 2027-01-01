"use client";

import { DemoLearnProvider } from "@/components/demo/demo-learn-provider";
import { DEFAULT_BUDDY } from "@zoonk/core/profile/default-buddy";
import { usePageNames } from "@zoonk/learn/shell/use-page-names";
import { Buddy } from "@zoonk/ui/components/buddy";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import {
  CompanyPage,
  CompanyPageHeader,
  CompanyPageName,
} from "@zoonk/ui/patterns/company-page/company-page";
import {
  BookOpenIcon,
  DumbbellIcon,
  EllipsisIcon,
  HomeIcon,
  type LucideIcon,
  MenuIcon,
  MessageCircleQuestionIcon,
  RouteIcon,
  SearchIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { StandInLook } from "./stand-in-look";
import { STAND_INS, type StandIn } from "./stand-ins";

export function useCompanyName(company: StandIn): string {
  const t = useExtracted("brandDemo");

  const names: Record<StandIn, string> = {
    bikes: t("Your bike shop"),
    booking: t("Your booking app"),
    company: t("Your company"),
    roastery: t("Your roastery"),
    robots: t({ description: "A made-up company that makes robots.", message: "Your robots" }),
  };

  return names[company];
}

export function CompanyMark({ className, company }: { className: string; company: StandIn }) {
  const { color, icon: Icon } = STAND_INS[company];

  return (
    <span
      className={cn(
        "flex items-center justify-center rounded-[22%] text-white inset-ring inset-ring-[light-dark(transparent,rgb(255_255_255/0.15))]",
        className,
      )}
      style={{ background: color }}
    >
      <Icon aria-hidden="true" className="size-[56%]" />
    </span>
  );
}

export function CompanyName({ company }: { company: StandIn }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5 text-sm font-semibold">
      <CompanyMark className="size-7 shrink-0" company={company} />
      <span className="leading-tight text-balance">{useCompanyName(company)}</span>
    </span>
  );
}

/** A screen a phone tall, whose capture is all of it. One of a company's own pages names it, and wears its look. */
export function BrandScreen({ children, company }: { children: ReactNode; company?: StandIn }) {
  const screen = (
    <div
      className="bg-background text-foreground flex h-dvh flex-col overflow-hidden"
      data-slot="demo-content"
    >
      {children}
    </div>
  );

  return (
    <DemoLearnProvider>
      {company ? <StandInLook company={company}>{screen}</StandInLook> : screen}
    </DemoLearnProvider>
  );
}

/** A company's page before anyone signs in. */
export function SiteFrame({ children, company }: { children: ReactNode; company: StandIn }) {
  const t = useExtracted("brandDemo");

  return (
    <BrandScreen company={company}>
      <CompanyPage>
        <CompanyPageHeader>
          <CompanyPageName>
            <CompanyName company={company} />
          </CompanyPageName>
          <span className="flex shrink-0 items-center gap-1">
            <span className={buttonVariants({ size: "bar", variant: "outline" })}>
              {t("Log in")}
            </span>
            <span className={buttonVariants({ edge: "end", size: "icon-bar", variant: "ghost" })}>
              <MenuIcon aria-hidden="true" className="size-5" />
            </span>
          </span>
        </CompanyPageHeader>
        {children}
      </CompanyPage>
    </BrandScreen>
  );
}

/** One of a company's own pages, under its name alone. */
export function StepFrame({ children, company }: { children: ReactNode; company: StandIn }) {
  return (
    <BrandScreen company={company}>
      <header className="flex h-16 shrink-0 items-center px-4">
        <CompanyName company={company} />
      </header>
      <main className="flex flex-1 flex-col px-4 pt-4">{children}</main>
    </BrandScreen>
  );
}

function Face({ className, name }: { className?: string; name: string }) {
  const initials = name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0]);

  return (
    <span
      className={cn(
        "bg-muted flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-medium",
        className,
      )}
    >
      {initials}
    </span>
  );
}

type Tab = { current?: boolean; icon: LucideIcon | "buddy"; label: string };

function Tabs({ tabs }: { tabs: Tab[] }) {
  return (
    <nav
      className="bg-background mt-auto grid border-t p-1.5 pb-2"
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
    >
      {tabs.map(({ current, icon: Icon, label }) => (
        <span
          className={cn(
            "text-2xs text-muted-foreground flex flex-col items-center gap-1 rounded-xl py-2 font-medium",
            current && "bg-muted text-foreground",
          )}
          key={label}
        >
          {Icon === "buddy" ? (
            <Buddy
              beltColor="white"
              className="size-5"
              energy={null}
              kind={DEFAULT_BUDDY.kind}
              view="face"
            />
          ) : (
            <Icon aria-hidden="true" className="size-5" />
          )}
          {label}
        </span>
      ))}
    </nav>
  );
}

function AppFrame({
  children,
  company,
  isTask = false,
  person,
  tabs,
}: {
  children: ReactNode;
  company: StandIn;
  isTask?: boolean;
  person: string;
  tabs: Tab[];
}) {
  return (
    <BrandScreen>
      {!isTask && (
        <header className="flex h-14 shrink-0 items-center justify-between px-4">
          <CompanyName company={company} />
          <Face name={person} />
        </header>
      )}
      <main
        className={cn(
          "flex min-h-0 flex-1 flex-col gap-8 overflow-hidden px-4",
          isTask ? "pt-6" : "pt-2",
        )}
      >
        {children}
      </main>
      <Tabs tabs={tabs} />
    </BrandScreen>
  );
}

/** The company's side: its dashboard. */
export function DashboardFrame({
  children,
  company = "booking",
  current,
  isTask,
}: {
  children: ReactNode;
  company?: StandIn;
  current: "courses" | "questions";
  isTask?: boolean;
}) {
  const t = useExtracted("brandDemo");

  return (
    <AppFrame
      company={company}
      isTask={isTask}
      person="Mira Okafor"
      tabs={[
        { icon: HomeIcon, label: t("Home") },
        {
          current: current === "questions",
          icon: MessageCircleQuestionIcon,
          label: t("Questions"),
        },
        { current: current === "courses", icon: BookOpenIcon, label: t("Courses") },
        { icon: UsersIcon, label: t("People") },
        { icon: EllipsisIcon, label: t("More") },
      ]}
    >
      {children}
    </AppFrame>
  );
}

/** The learner's side, open on their plan's stages. */
export function PlanFrame({ children }: { children: ReactNode }) {
  const t = useExtracted("brandDemo");
  const { learn, practice } = usePageNames();

  return (
    <AppFrame
      company="company"
      person="Ana Souza"
      tabs={[
        { current: true, icon: RouteIcon, label: learn },
        { icon: DumbbellIcon, label: practice },
        { icon: "buddy", label: "Zu" },
        { icon: SearchIcon, label: t("Search") },
      ]}
    >
      {children}
    </AppFrame>
  );
}
