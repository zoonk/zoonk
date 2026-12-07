"use client";

import {
  HelpLimitNotice,
  LessonLimitNotice,
  MindMapLimitNotice,
} from "@zoonk/learn/_components/help-limit-notice";
import { AllowanceCells, AllowanceReadout, LimitRow } from "@zoonk/learn/_components/limit-row";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { Button } from "@zoonk/ui/components/button";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { ChevronRightIcon, DumbbellIcon, LockOpenIcon, NotebookPenIcon } from "lucide-react";
import { ADAPTERS } from "../../design/moments/celebration-specimens";
import { DAY_MS } from "./specimen-dates";

const ROUTES = { signUp: "#", upgrade: "#" };

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <h2 className="text-label">{children}</h2>;
}

function Link({
  children,
  className,
  href,
}: {
  children: React.ReactNode;
  className?: string;
  href: string;
}) {
  return (
    <a className={className} href={href}>
      {children}
    </a>
  );
}

const SHARED = { linkComponent: Link, routes: ROUTES };
const DAYS_AWAY = 26;
const BREAK_SECONDS = 42;
const MONTH = 20;
const DAY = 3;
const MOST = 10;
const DOZEN = 12;
const COUNTS = [1, DAY, DAYS_PER_WEEK, MOST, DOZEN, MONTH];

function inDays(days: number): string {
  return new Date(Date.now() + days * DAY_MS).toISOString();
}

function Chevron() {
  return <ChevronRightIcon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />;
}

function getRow(state: string): React.ReactNode {
  switch (state) {
    case "month":
      return (
        <LessonLimitNotice
          {...SHARED}
          allowance={{ left: 0, total: MONTH }}
          limit={{
            availableAt: inDays(DAYS_AWAY),
            period: "rolling30Days",
            status: "limitReached",
            tier: "free",
          }}
        />
      );
    case "unknown":
      return (
        <HelpLimitNotice
          {...SHARED}
          kind="messages"
          limit={{ status: "limitReached", tier: "free" }}
        />
      );
    case "left":
      return (
        <>
          <LimitRow
            action={<Chevron />}
            allowance={{ left: 2, total: MONTH }}
            mark={<LockOpenIcon aria-hidden="true" />}
            when="2 left"
          >
            Free lessons
          </LimitRow>
          <LimitRow
            allowance={{ left: 1, total: DAY }}
            mark={<LockOpenIcon aria-hidden="true" />}
            when="1 left today"
          >
            New maps
          </LimitRow>
        </>
      );
    case "plus":
      return (
        <HelpLimitNotice {...SHARED} kind="runs" limit={{ status: "limitReached", tier: "plus" }} />
      );
    case "guest":
      return <HelpLimitNotice {...SHARED} kind="questions" limit={{ status: "signUpRequired" }} />;
    case "break":
      return (
        <HelpLimitNotice
          {...SHARED}
          kind="messages"
          limit={{ retryAfterSeconds: BREAK_SECONDS, status: "slowDown" }}
        />
      );
    case "back":
      return (
        <LessonLimitNotice
          {...SHARED}
          action={
            <Button size="sm" variant="outline">
              Start
            </Button>
          }
          limit={{
            availableAt: inDays(-1),
            period: "rolling30Days",
            status: "limitReached",
            tier: "free",
          }}
        />
      );
    case "action":
      return (
        <LessonLimitNotice
          {...SHARED}
          action={
            <Button size="sm" variant="outline">
              Try again
            </Button>
          }
          allowance={{ left: 0, total: MONTH }}
          limit={{
            availableAt: inDays(1),
            period: "rolling30Days",
            status: "limitReached",
            tier: "free",
          }}
        />
      );
    default:
      return (
        <MindMapLimitNotice
          {...SHARED}
          allowance={{ left: 0, total: DAY }}
          limit={{ status: "limitReached", tier: "free" }}
        />
      );
  }
}

function OnItsScreen() {
  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-6">
        <h1 className="text-title">You&apos;ve used your free lessons</h1>
        <AllowanceReadout
          allowance={{ left: 0, total: MONTH }}
          back={
            <>
              more on <strong>Dec 27</strong>
            </>
          }
          left={
            <>
              <strong>0</strong> of 20 left
            </>
          }
        />
      </div>

      <section className="flex flex-col gap-1">
        <SectionLabel>Open now</SectionLabel>
        <ListGroup>
          <ListRowButton>
            <ListRowIcon>
              <NotebookPenIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>Mistakes notebook</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>1</ListRowTrailing>
          </ListRowButton>
          <ListRowButton>
            <ListRowIcon>
              <DumbbellIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>Practice</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>15 min</ListRowTrailing>
          </ListRowButton>
        </ListGroup>
      </section>

      <section className="flex flex-col gap-3">
        <SectionLabel>Every count</SectionLabel>
        {COUNTS.map((total) => (
          <div className="flex items-center justify-between gap-4" key={total}>
            <span className="text-muted-foreground font-mono text-xs">{total}</span>
            <AllowanceCells allowance={{ left: Math.floor(total / DAY), total }} />
            <AllowanceCells
              allowance={{ left: Math.floor(total / DAY), total }}
              className="max-w-48"
              size="screen"
            />
          </div>
        ))}
      </section>
    </div>
  );
}

/** The row where it sits: under the section it limits, on a page's column. */
export function LimitRowSpecimen({ state }: { state: string }) {
  return (
    <LearnProvider adapters={ADAPTERS}>
      <main className="bg-background text-foreground max-w-column mx-auto flex min-h-dvh w-full flex-col gap-1 px-4 py-8">
        {state === "screen" ? (
          <OnItsScreen />
        ) : (
          <>
            <SectionLabel>No map yet</SectionLabel>
            <div className="border-border border-b">{getRow(state)}</div>
            <p className="text-muted-foreground flex min-h-11 items-center text-sm font-medium">
              44 chapters with no map
            </p>
          </>
        )}
      </main>
    </LearnProvider>
  );
}
