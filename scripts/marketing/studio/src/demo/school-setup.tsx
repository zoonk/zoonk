"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Button } from "@zoonk/ui/components/button";
import { Switch } from "@zoonk/ui/components/switch";
import { cn } from "@zoonk/ui/lib/utils";
import {
  BanIcon,
  BookOpenIcon,
  CalendarDaysIcon,
  DownloadIcon,
  EyeIcon,
  FileTextIcon,
  FlagIcon,
  MapPinIcon,
  MicIcon,
  PencilIcon,
  PresentationIcon,
  SchoolIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { PageHead, Row, SchoolPage, SchoolStep } from "./school-frame";

const PRINCIPAL = "Dana Cole";

/** A class list that was read, with the only questions it left. */
export function ListRead() {
  const t = useExtracted("schoolDemo");

  const counts = [
    { count: 412, name: t("students") },
    { count: 18, name: t("classes") },
    { count: 38, name: t("staff") },
  ];

  const doubts = [
    { one: "Maya Singh, 3A", other: "Maya J. Singh, 3A" },
    { one: "Leo Vance, 8B", other: "Leonard Vance, 8B" },
  ];

  return (
    <SchoolStep action={t("Add everyone")} title={t("We read your list")}>
      <div className="flex justify-between gap-4">
        {counts.map(({ count, name }) => (
          <span className="flex flex-col gap-1" key={name}>
            <BigQuantity>{String(count)}</BigQuantity>
            <span className="text-muted-foreground text-sm">{name}</span>
          </span>
        ))}
      </div>
      <PageSection>
        <PageSectionTitle>{t("Are these the same person?")}</PageSectionTitle>
        <ListGroup>
          {doubts.map(({ one, other }) => (
            <Row
              key={one}
              sub={other}
              tail={
                <span className="flex gap-2 self-center">
                  <Button variant="outline">{t("No")}</Button>
                  <Button variant="outline">{t("Yes")}</Button>
                </span>
              }
            >
              {one}
            </Row>
          ))}
        </ListGroup>
      </PageSection>
    </SchoolStep>
  );
}

/** A school we prepared nothing for: its own list and its own rules, each open to change. */
export function OwnRules() {
  const t = useExtracted("schoolDemo");

  const rules = [
    { icon: MapPinIcon, name: t("Ghana") },
    { icon: BookOpenIcon, name: t("Your own curriculum") },
    { icon: PresentationIcon, name: t("Primary 1 to 6") },
    { icon: FlagIcon, name: t("0 to 100, pass at 50") },
    { icon: CalendarDaysIcon, name: t("Three terms, from September") },
  ];

  return (
    <SchoolStep
      action={t("Looks right")}
      school="adinkra"
      title={t("Here’s how your school works")}
    >
      <ListGroup>
        {rules.map(({ icon, name }) => (
          <Row
            icon={icon}
            key={name}
            tail={
              <PencilIcon aria-hidden="true" className="text-muted-foreground size-4 self-center" />
            }
          >
            {name}
          </Row>
        ))}
      </ListGroup>
    </SchoolStep>
  );
}

/** What AI may do, by grade, and what it never does. */
export function AiSettings() {
  const t = useExtracted("schoolDemo");

  const grades = [
    { grades: t("Grades K to 2"), state: t("Off") },
    { grades: t("Grades 3 to 5"), state: t("Off") },
    { grades: t("Grades 6 to 8"), on: true, state: t("With the teacher") },
  ];

  const staff = [
    { icon: PencilIcon, name: t("Drafts plans, tests and report comments"), on: true },
    { icon: EyeIcon, name: t("Reads handwriting"), on: true },
    { icon: MicIcon, name: t("Listens to students read aloud"), on: false },
  ];

  return (
    <SchoolPage current="settings" person={PRINCIPAL} who="principal">
      <PageHead back={t("Settings")}>{t("Artificial intelligence")}</PageHead>
      <PageSection className="gap-4">
        <PageSectionTitle>{t("Students can ask for help in a lesson")}</PageSectionTitle>
        <div className="grid grid-cols-3 gap-2">
          {grades.map(({ grades: name, on, state }) => (
            <span
              className={cn(
                "flex flex-col justify-between gap-6 rounded-2xl p-3.5",
                on ? "ring-foreground bg-muted ring-2 ring-inset" : "bg-muted/60",
              )}
              key={name}
            >
              <span className="text-muted-foreground text-sm">{name}</span>
              <span className="text-base leading-5 font-semibold tracking-[-0.01em]">{state}</span>
            </span>
          ))}
        </div>
      </PageSection>
      <PageSection>
        <PageSectionTitle>{t("For teachers")}</PageSectionTitle>
        <ListGroup>
          {staff.map(({ icon, name, on }) => (
            <Row
              icon={icon}
              key={name}
              tail={<Switch aria-label={name} className="self-center" defaultChecked={on} />}
            >
              {name}
            </Row>
          ))}
        </ListGroup>
      </PageSection>
      <PageSection>
        <PageSectionTitle>{t("Never, in any school")}</PageSectionTitle>
        <ListGroup>
          {[t("Gives a final grade"), t("Labels a student"), t("Learns from students’ work")].map(
            (name) => (
              <Row icon={BanIcon} key={name} tail={null}>
                {name}
              </Row>
            ),
          )}
        </ListGroup>
      </PageSection>
    </SchoolPage>
  );
}

/** What a town agreed to, and nothing to buy. */
export function TownContract() {
  const t = useExtracted("schoolDemo");

  return (
    <SchoolPage
      action={
        <EnterButton className="w-full">
          <DownloadIcon aria-hidden="true" data-icon="inline-start" />
          {t("Download the contract")}
        </EnterButton>
      }
      current="settings"
      person="Teresa Vidal"
      who="principal"
      schools={["cedar"]}
    >
      <PageHead back={t("Settings")}>{t("Contract")}</PageHead>
      <span className="flex flex-col gap-1">
        <BigQuantity>
          {t("{count, plural, one {# school} other {# schools}}", { count: 14 })}
        </BigQuantity>
        <span className="text-muted-foreground text-sm">{t("open until July 31")}</span>
      </span>
      <ListGroup>
        <Row end={t("School and lessons")} icon={SchoolIcon} tail={null}>
          {t({ description: "What a contract includes, as a plan's name.", message: "Plan" })}
        </Row>
        <Row
          end={t({
            description: "How many students a town has now, of all its contract covers.",
            message: "{now} of {all}",
            values: { all: "3,000", now: "2,941" },
          })}
          icon={UsersIcon}
          tail={null}
        >
          {t("Students")}
        </Row>
      </ListGroup>
      <PageSection>
        <PageSectionTitle>{t("Invoices")}</PageSectionTitle>
        <ListGroup>
          <Row end={t("Paid")} icon={FileTextIcon}>
            {t("September")}
          </Row>
          <Row end={t("Paid")} icon={FileTextIcon}>
            {t("August")}
          </Row>
        </ListGroup>
      </PageSection>
    </SchoolPage>
  );
}
