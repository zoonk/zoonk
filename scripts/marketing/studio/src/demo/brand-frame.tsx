"use client";

import { DemoLearnProvider } from "@/components/demo/demo-learn-provider";
import { DEFAULT_BUDDY } from "@zoonk/core/profile/default-buddy";
import { Buddy } from "@zoonk/ui/components/buddy";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import {
  BookOpenIcon,
  EllipsisIcon,
  HomeIcon,
  type LucideIcon,
  MapIcon,
  MenuIcon,
  MessageCircleQuestionIcon,
  PaperclipIcon,
  SearchIcon,
  SunIcon,
  UsersIcon,
  XIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { STAND_INS, type StandIn } from "../../../../../apps/brands/src/lib/stand-ins";

function useCompanyName(company: StandIn): string {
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

function CompanyMark({ className, company }: { className: string; company: StandIn }) {
  const { color, icon: Icon } = STAND_INS[company];

  return (
    <span
      className={cn(
        "flex items-center justify-center rounded-[22%] text-white dark:inset-ring dark:inset-ring-white/15",
        className,
      )}
      style={{ background: color }}
    >
      <Icon aria-hidden="true" className="size-[56%]" />
    </span>
  );
}

function CompanyName({ company }: { company: StandIn }) {
  return (
    <span className="flex items-center gap-2.5">
      <CompanyMark className="size-7" company={company} />
      <span className="text-sm font-semibold">{useCompanyName(company)}</span>
    </span>
  );
}

/** A screen a phone tall, whose capture is all of it. */
function BrandScreen({ children }: { children: ReactNode }) {
  return (
    <DemoLearnProvider>
      <div
        className="bg-background text-foreground flex h-dvh flex-col overflow-hidden"
        data-slot="demo-content"
      >
        {children}
      </div>
    </DemoLearnProvider>
  );
}

/** A company's page before anyone signs in. */
export function SiteFrame({ children, company }: { children: ReactNode; company: StandIn }) {
  return (
    <BrandScreen>
      <header className="flex h-16 shrink-0 items-center justify-between px-4">
        <CompanyName company={company} />
        <span className={buttonVariants({ size: "icon-lg", variant: "ghost" })}>
          <MenuIcon aria-hidden="true" className="size-5" />
        </span>
      </header>
      {children}
    </BrandScreen>
  );
}

/** The first page of a company's academy, where its mark stands over the title. */
export function AcademyFrame({ children, company }: { children: ReactNode; company: StandIn }) {
  return (
    <BrandScreen>
      <header className="flex h-14 shrink-0 items-center justify-end px-4">
        <span className={buttonVariants({ size: "icon-lg", variant: "ghost" })}>
          <MenuIcon aria-hidden="true" className="size-5" />
        </span>
      </header>
      <CompanyMark className="mx-auto mb-3 size-14 shrink-0" company={company} />
      {children}
    </BrandScreen>
  );
}

/** One step of starting: the company's name over one title. */
export function StepFrame({ children, company }: { children: ReactNode; company: StandIn }) {
  return (
    <BrandScreen>
      <header className="flex h-16 shrink-0 items-center px-4">
        <CompanyName company={company} />
      </header>
      <main className="flex flex-1 flex-col px-4 pt-4">{children}</main>
    </BrandScreen>
  );
}

export function Face({ className, name }: { className?: string; name: string }) {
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
  person,
  tabs,
}: {
  children: ReactNode;
  company: StandIn;
  person: string;
  tabs: Tab[];
}) {
  return (
    <BrandScreen>
      <header className="flex h-14 shrink-0 items-center justify-between px-4">
        <CompanyName company={company} />
        <Face name={person} />
      </header>
      <main className="flex min-h-0 flex-1 flex-col gap-8 overflow-hidden px-4 pt-2">
        {children}
      </main>
      <Tabs tabs={tabs} />
    </BrandScreen>
  );
}

/** The company's side: its dashboard. */
export function DashboardFrame({
  children,
  current,
}: {
  children: ReactNode;
  current: "courses" | "more" | "people" | "problems";
}) {
  const t = useExtracted("brandDemo");

  return (
    <AppFrame
      company="booking"
      person="Mira Okafor"
      tabs={[
        { icon: HomeIcon, label: t("Home") },
        { current: current === "problems", icon: MessageCircleQuestionIcon, label: t("Problems") },
        { current: current === "courses", icon: BookOpenIcon, label: t("Courses") },
        { current: current === "people", icon: UsersIcon, label: t("People") },
        { current: current === "more", icon: EllipsisIcon, label: t("More") },
      ]}
    >
      {children}
    </AppFrame>
  );
}

/** The learner's side, open on their plan. */
export function PlanFrame({ children }: { children: ReactNode }) {
  const t = useExtracted("brandDemo");

  return (
    <AppFrame
      company="company"
      person="Ana Souza"
      tabs={[
        { icon: SunIcon, label: t("Today") },
        { current: true, icon: MapIcon, label: t("Plan") },
        { icon: "buddy", label: "Zu" },
        { icon: SearchIcon, label: t("Search") },
      ]}
    >
      {children}
    </AppFrame>
  );
}

/** The box a visitor brings a problem to, with what they typed or an example of it. */
export function ProblemBox({
  example,
  label,
  photo,
  submit,
  typed,
}: {
  example?: string;
  label: string;
  photo?: string;
  /** The button, where it isn't a visitor's "Build my plan". */
  submit?: string;
  typed?: string;
}) {
  const t = useExtracted("brandDemo");

  return (
    <div className="border-input bg-card flex w-full flex-col gap-4 rounded-2xl border p-4 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_12px_32px_-16px_rgb(0_0_0/0.18)]">
      <p className="min-h-14 text-lg leading-7 font-medium tracking-[-0.01em]">
        {label} {typed}
        {example && <span className="text-muted-foreground font-normal">{example}</span>}
      </p>
      {photo && (
        <span className="bg-muted flex h-9 w-fit max-w-full items-center gap-1.5 rounded-md pr-1 pl-3 text-sm">
          <span className="size-5 rounded-sm bg-[linear-gradient(135deg,#7d8794,#3b4350)]" />
          <span className="truncate">{photo}</span>
          <span className={buttonVariants({ size: "icon-sm", variant: "ghost" })}>
            <XIcon aria-hidden="true" />
          </span>
        </span>
      )}
      <span className="flex items-center justify-between gap-2">
        <span
          className={buttonVariants({
            className: "text-muted-foreground -ml-2",
            size: "icon-bar",
            variant: "ghost",
          })}
        >
          <PaperclipIcon aria-hidden="true" />
        </span>
        <span className={buttonVariants({ size: "bar" })}>{submit ?? t("Build my plan")}</span>
      </span>
    </div>
  );
}
