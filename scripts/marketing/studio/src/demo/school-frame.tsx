"use client";

import { DemoLearnProvider } from "@/components/demo/demo-learn-provider";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageHeader, PageHeaderContent, PageTitle } from "@zoonk/learn/_components/page";
import { type Subject, SubjectGlyph } from "@zoonk/learn/_components/subject-label";
import { PlaceTabBar } from "@zoonk/learn/shell/place-navigation";
import { type FramePlace } from "@zoonk/learn/shell/places";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import {
  BookOpenIcon,
  ChartColumnIcon,
  ChevronLeftIcon,
  type LucideIcon,
  MessageCircleIcon,
  PresentationIcon,
  PrinterIcon,
  SettingsIcon,
  SunIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { Face } from "./brand-frame";

/** Made up, and from several countries: no real school appears. */
export const SCHOOLS = {
  acacias: { color: "#b45309", name: "Colegio Las Acacias" },
  adinkra: { color: "#7f1d3a", name: "Adinkra Hill School" },
  aguas: { color: "#15803d", name: "Escola Jardim das Águas" },
  cedar: { color: "#0f766e", name: "Cedar Valley Schools" },
  maple: { color: "#5b21b6", name: "Maple Street School" },
  riverbend: { color: "#1d4ed8", name: "Riverbend School" },
} as const;

export type SchoolId = keyof typeof SCHOOLS;

export function Crest({ className, school }: { className?: string; school: SchoolId }) {
  return <CompanyMark className={cn("size-7", className)} {...SCHOOLS[school]} />;
}

/** A screen a phone tall, whose capture is all of it. */
export function SchoolScreen({ children }: { children: ReactNode }) {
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

function TopBar({
  person,
  schools,
}: {
  person?: string;
  /** Several for someone whose children go to different ones. */
  schools: readonly SchoolId[];
}) {
  const [first] = schools;

  return (
    <header className="flex h-14 shrink-0 items-center justify-between px-4">
      <span className="flex min-w-0 items-center gap-2.5">
        {schools.map((school) => (
          <Crest key={school} school={school} />
        ))}
        {first && schools.length === 1 && (
          <span className="truncate text-sm font-semibold">{SCHOOLS[first].name}</span>
        )}
      </span>
      {person && <Face name={person} />}
    </header>
  );
}

type PlaceId = "classes" | "library" | "messages" | "people" | "results" | "settings" | "today";
type Role = "family" | "principal" | "student" | "teacher";

function usePlaces(role: Role): FramePlace[] {
  const t = useExtracted("schoolDemo");

  const all: Record<PlaceId | "subjects", Omit<FramePlace, "href" | "tab">> = {
    classes: { icon: PresentationIcon, label: t("Classes") },
    library: { icon: BookOpenIcon, label: t("Library") },
    messages: { icon: MessageCircleIcon, label: t("Messages") },
    people: { icon: UsersIcon, label: t("People") },
    results: { icon: ChartColumnIcon, label: t("Results") },
    settings: { icon: SettingsIcon, label: t("Settings") },
    subjects: { icon: BookOpenIcon, label: t("Subjects") },
    today: { icon: SunIcon, label: t("Today") },
  };

  const shown = {
    family: ["today", "messages"],
    principal: ["today", "people", "classes", "results", "library", "messages", "settings"],
    student: ["today", "subjects"],
    teacher: ["today", "classes", "library", "messages"],
  } as const satisfies Record<Role, (keyof typeof all)[]>;

  const tabs = 4;

  return shown[role].map((id, index) => ({ ...all[id], href: `/${id}`, tab: index < tabs }));
}

const RIVERBEND: readonly SchoolId[] = ["riverbend"];

/** A signed-in page on a phone, with its tabs or, in their place, its one action. */
export function SchoolPage({
  action,
  children,
  current,
  person,
  schools = RIVERBEND,
  who = "teacher",
}: {
  /** The page's main action, pinned under it. */
  action?: ReactNode;
  children: ReactNode;
  current: string;
  person: string;
  schools?: readonly SchoolId[];
  who?: Role;
}) {
  const t = useExtracted("schoolDemo");
  const places = usePlaces(who);

  return (
    <SchoolScreen>
      <TopBar person={person} schools={schools} />
      <main className="flex min-h-0 flex-1 flex-col gap-8 overflow-hidden px-4 pt-2">
        {children}
      </main>
      {action ? (
        <PinnedAction>{action}</PinnedAction>
      ) : (
        <PlaceTabBar label={t("Main menu")} pathname={`/${current}`} places={places} />
      )}
    </SchoolScreen>
  );
}

/** A full screen for one thing: a question, a choice, a setup step. */
export function SchoolStep({
  action,
  children,
  school = "riverbend",
  title,
}: {
  action?: string;
  children: ReactNode;
  school?: SchoolId;
  title: ReactNode;
}) {
  return (
    <SchoolScreen>
      <TopBar schools={[school]} />
      <main className="flex min-h-0 flex-1 flex-col gap-8 overflow-hidden px-4 pt-4">
        <PageTitle variant="headline">{title}</PageTitle>
        {children}
      </main>
      {action && (
        <PinnedAction>
          <EnterButton className="w-full">{action}</EnterButton>
        </PinnedAction>
      )}
    </SchoolScreen>
  );
}

function PinnedAction({ children }: { children: ReactNode }) {
  return (
    <div className="bg-background relative z-10 shrink-0 px-4">
      <BottomBar>
        <BottomBarActions>{children}</BottomBarActions>
      </BottomBar>
    </div>
  );
}

export function PageHead({
  back,
  children,
  end,
}: {
  back?: string;
  children: string;
  end?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      {back && (
        <span className="text-muted-foreground -ml-1.5 flex h-8 w-fit items-center gap-0.5 text-sm font-medium">
          <ChevronLeftIcon aria-hidden="true" className="size-4" />
          {back}
        </span>
      )}
      <PageHeader className="items-center">
        <PageHeaderContent>
          <PageTitle>{children}</PageTitle>
        </PageHeaderContent>
        {end}
      </PageHeader>
    </div>
  );
}

export function Row({
  children,
  end,
  face,
  icon: Icon,
  lead,
  sub,
  subject,
  tail,
}: {
  children: ReactNode;
  end?: ReactNode;
  face?: string;
  icon?: LucideIcon;
  lead?: ReactNode;
  sub?: string;
  subject?: Subject;
  /** In place of the chevron; `null` for a row that opens nothing. */
  tail?: ReactNode;
}) {
  return (
    <ListRowLink end={tail === null ? <span /> : tail} href="#">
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
      {subject && (
        <ListRowLeading>
          <SubjectGlyph subject={subject} />
        </ListRowLeading>
      )}
      <ListRowContent>
        <ListRowTitle>{children}</ListRowTitle>
        {sub && <ListRowDescription>{sub}</ListRowDescription>}
      </ListRowContent>
      {end !== undefined && <ListRowTrailing>{end}</ListRowTrailing>}
    </ListRowLink>
  );
}

const PERCENT = 100;

/** How well one thing is known, by name and by number. */
export function SkillBar({ name, share }: { name: string; share: number }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="flex justify-between gap-3 text-sm">
        <span>{name}</span>
        <span className="text-muted-foreground font-mono text-xs leading-5">
          {Math.round(share * PERCENT)}%
        </span>
      </span>
      <Meter>
        <MeterFill className="bg-success" share={share} />
      </Meter>
    </div>
  );
}

/** How many picked each answer, the right one in color. */
export function AnswerBars({
  answers,
  onCard = false,
}: {
  answers: readonly { count: number; label: string; right?: boolean }[];
  onCard?: boolean;
}) {
  const most = Math.max(...answers.map(({ count }) => count)) + 1;

  return (
    <div className="flex flex-col gap-2.5">
      {answers.map(({ count, label, right }) => (
        <div
          className="grid grid-cols-[2.5rem_minmax(0,1fr)_1.5rem] items-center gap-3"
          key={label}
        >
          <span className={cn("text-sm", right && "font-semibold")}>{label}</span>
          <Meter className={cn("h-2.5", onCard && "bg-background")}>
            <MeterFill className={right ? "bg-success" : "bg-foreground/25"} share={count / most} />
          </Meter>
          <span className="text-right font-mono text-xs tabular-nums">{count}</span>
        </div>
      ))}
    </div>
  );
}

export function PrintButton() {
  const t = useExtracted("schoolDemo");

  return (
    <Button size="bar" variant="outline">
      <PrinterIcon aria-hidden="true" data-icon="inline-start" />
      {t("Print")}
    </Button>
  );
}
