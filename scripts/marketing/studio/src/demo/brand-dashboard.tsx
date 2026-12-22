"use client";

import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import {
  PageHeader,
  PageHeaderContent,
  PageSection,
  PageSectionTitle,
  PageTitle,
} from "@zoonk/learn/_components/page";
import { PageTab, PageTabs, PageTabsGroup } from "@zoonk/learn/_components/page-tabs";
import { DoneMark, StatusMark } from "@zoonk/learn/_components/status-mark";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import {
  FileTextIcon,
  FlagIcon,
  GitBranchIcon,
  GlobeIcon,
  type LucideIcon,
  PlusIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { DashboardFrame, Face, PlanFrame, ProblemBox } from "./brand-frame";

function Head({ children, end }: { children: ReactNode; end?: ReactNode }) {
  return (
    <PageHeader>
      <PageHeaderContent>
        <PageTitle>{children}</PageTitle>
      </PageHeaderContent>
      {end}
    </PageHeader>
  );
}

function Row({
  children,
  end,
  icon: Icon,
}: {
  children: ReactNode;
  end: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <ListRowLink href="#">
      {Icon && (
        <ListRowIcon>
          <Icon aria-hidden="true" />
        </ListRowIcon>
      )}
      <ListRowContent>
        <ListRowTitle>{children}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>{end}</ListRowTrailing>
    </ListRowLink>
  );
}

type Problem = { name: string; people: number };

function ProblemGroup({
  answered,
  most,
  problems,
  title,
}: {
  answered: boolean;
  most: number;
  problems: Problem[];
  title: string;
}) {
  return (
    <PageSection>
      <PageSectionTitle>{title}</PageSectionTitle>
      <ListGroup>
        {problems.map(({ name, people }) => (
          <ListRowLink href="#" key={name}>
            <ListRowContent>
              <ListRowTitle>{name}</ListRowTitle>
            </ListRowContent>
            <span className="flex w-20 items-center self-center">
              <span
                className={cn("h-2 rounded-full", answered ? "bg-foreground/15" : "bg-success")}
                style={{ width: `${(people / most) * 100}%` }}
              />
            </span>
            <ListRowTrailing className="w-6 justify-end">{people}</ListRowTrailing>
          </ListRowLink>
        ))}
      </ListGroup>
    </PageSection>
  );
}

export function ProblemsPage() {
  const t = useExtracted("brandDemo");
  const abroad = { name: t("Guests abroad see no free times"), people: 47 };

  return (
    <DashboardFrame current="problems">
      <Head>{t("Problems")}</Head>
      <ProblemGroup
        answered={false}
        most={abroad.people}
        problems={[abroad, { name: t("Book a room with the meeting"), people: 17 }]}
        title={t({
          description: "Over problems a company's customers have that no lesson answers yet.",
          message: "Needs a lesson",
        })}
      />
      <ProblemGroup
        answered
        most={abroad.people}
        problems={[
          { name: t("Share meetings across a team"), people: 38 },
          { name: t("Stop people booking at the last minute"), people: 31 },
          { name: t("Take payment before a call"), people: 22 },
          { name: t("Send a reminder by text"), people: 9 },
        ]}
        title={t({
          description: "Over problems a company's customers have that a lesson already answers.",
          message: "Has a lesson",
        })}
      />
    </DashboardFrame>
  );
}

const PEOPLE = [
  { email: "ana@souza.example", lessons: 11, name: "Ana Souza" },
  { email: "hana@kim.example", lessons: 6, name: "Hana Kim" },
  { email: "joao@teixeira.example", lessons: 14, name: "João Teixeira" },
  { email: "lena@fischer.example", lessons: 3, name: "Lena Fischer" },
  { email: "omar@haddad.example", lessons: 8, name: "Omar Haddad" },
  { email: "priya@nair.example", lessons: 5, name: "Priya Nair" },
  { email: "tom@becker.example", lessons: 2, name: "Tom Becker" },
];

export function PeoplePage() {
  const t = useExtracted("brandDemo");
  const people = t("People");

  return (
    <DashboardFrame current="people">
      <Head
        end={
          <Button size="bar" variant="outline">
            {t({ description: "Downloads the list of people.", message: "Export" })}
          </Button>
        }
      >
        {people}
      </Head>
      <PageTabsGroup>
        <PageTabs label={people}>
          <PageTab count={1204} current href="#">
            {t("Everyone")}
          </PageTab>
          <PageTab count={318} current={false} href="#">
            {t({
              description: "People who follow a company to hear what's new.",
              message: "Following",
            })}
          </PageTab>
        </PageTabs>
        <ListGroup>
          {PEOPLE.map(({ email, lessons, name }) => (
            <ListRowLink href="#" key={email}>
              <ListRowLeading>
                <Face name={name} />
              </ListRowLeading>
              <span className="grid min-w-0 flex-1 py-3 text-sm">
                <span className="truncate font-medium">{name}</span>
                <span className="text-muted-foreground truncate">{email}</span>
              </span>
              <ListRowTrailing>
                {t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons })}
              </ListRowTrailing>
            </ListRowLink>
          ))}
        </ListGroup>
      </PageTabsGroup>
    </DashboardFrame>
  );
}

const DOCS = {
  code: "yourapp/examples",
  help: { name: "yourapp.com/docs", pages: 214 },
  news: { name: "yourapp.com/news", pages: 1 },
  playbook: { pages: 32 },
};

export function DocsPage() {
  const t = useExtracted("brandDemo");

  const pages = (count: number) => t("{count, plural, one {# page} other {# pages}}", { count });

  return (
    <DashboardFrame current="more">
      <Head
        end={
          <Button size="bar" variant="outline">
            <PlusIcon aria-hidden="true" data-icon="inline-start" />
            {t("Add")}
          </Button>
        }
      >
        {t({ description: "A company's documents.", message: "Docs" })}
      </Head>
      <ListGroup>
        <Row end={pages(DOCS.help.pages)} icon={GlobeIcon}>
          {DOCS.help.name}
        </Row>
        <Row end={pages(DOCS.news.pages)} icon={GlobeIcon}>
          {DOCS.news.name}
        </Row>
        <Row end={pages(DOCS.playbook.pages)} icon={FileTextIcon}>
          {t({ description: "A document's file name.", message: "Support playbook.pdf" })}
        </Row>
        <Row
          end={t({
            description: "Only the company's team sees this document.",
            message: "Private",
          })}
          icon={GitBranchIcon}
        >
          {DOCS.code}
        </Row>
      </ListGroup>
    </DashboardFrame>
  );
}

export function NewCoursePage() {
  const t = useExtracted("brandDemo");

  return (
    <DashboardFrame current="courses">
      <Head>{t("New course")}</Head>
      <ProblemBox
        example={t({
          description: "Finishes “People will be able to”, as an example of a course to ask for.",
          message: "book guests in other time zones…",
        })}
        label={t({
          description:
            "Starts the sentence a company finishes to ask for a course: “People will be able to book guests in other time zones”.",
          message: "People will be able to",
        })}
      />
      <PageSection>
        <PageSectionTitle>
          {t({
            description: "Over things a company's customers ask for, each finishing the sentence.",
            message: "People keep asking to",
          })}
        </PageSectionTitle>
        <ListGroup>
          <Row end={47}>{t("Let guests abroad book me")}</Row>
          <Row end={17}>{t("Connect two calendars")}</Row>
        </ListGroup>
      </PageSection>
    </DashboardFrame>
  );
}

function PlanRow({ children, state }: { children: ReactNode; state: "current" | "done" | "todo" }) {
  return (
    <ListRow aria-current={state === "current" ? "step" : undefined}>
      <ListRowLeading>
        {state === "done" ? (
          <DoneMark className="size-4" />
        ) : (
          <StatusMark status={state === "current" ? "next" : "todo"} />
        )}
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle className={cn(state === "done" && "text-muted-foreground")}>
          {children}
        </ListRowTitle>
      </ListRowContent>
    </ListRow>
  );
}

export function JobPlan() {
  const t = useExtracted("brandDemo");

  return (
    <PlanFrame>
      <Head>{t("Plan")}</Head>
      <ListGroup>
        <PlanRow state="done">{t("How app subscriptions work")}</PlanRow>
        <PlanRow state="current">{t("What your product does")}</PlanRow>
        <PlanRow state="todo">{t("Find out why a purchase failed")}</PlanRow>
        <PlanRow state="todo">{t("Answer an upset developer")}</PlanRow>
        <PlanRow state="todo">{t("Practice interview")}</PlanRow>
        <ListRow>
          <ListRowIcon>
            <FlagIcon aria-hidden="true" className="text-foreground" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Developer Support Engineer")}</ListRowTitle>
          </ListRowContent>
        </ListRow>
      </ListGroup>
    </PlanFrame>
  );
}
