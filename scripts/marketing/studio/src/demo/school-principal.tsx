"use client";

import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import {
  DownloadIcon,
  EarIcon,
  FileTextIcon,
  MessageCircleIcon,
  PhoneIcon,
  SearchIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { Face } from "./brand-frame";
import { PageHead, Row, SchoolPage } from "./school-frame";

const MISSING = "Dylan Price";

const PRINCIPAL = "Dana Cole";

/** A principal's morning: who to call first, then what waits. */
export function PrincipalToday() {
  const t = useExtracted("schoolDemo");

  return (
    <SchoolPage current="today" person={PRINCIPAL} who="principal">
      <PageHead>{t("Today")}</PageHead>
      <div className="ring-border -mt-2 flex flex-col gap-5 rounded-2xl p-5 ring-1 ring-inset">
        <span className="flex items-center gap-3.5">
          <Face className="size-11 text-sm" name={MISSING} />
          <span className="flex flex-col gap-0.5">
            <span className="text-lg leading-6 font-semibold tracking-[-0.02em]">{`${MISSING}, 8B`}</span>
            <span className="text-muted-foreground text-sm">
              {t("Not here, and the family didn’t know")}
            </span>
          </span>
        </span>
        <Button size="lg">
          <PhoneIcon aria-hidden="true" data-icon="inline-start" />
          {t("Call the family")}
        </Button>
      </div>
      <PageSection>
        <PageSectionTitle>{t("Also waiting")}</PageSectionTitle>
        <ListGroup>
          <Row end="7C, 8B" icon={UsersIcon}>
            {t("Attendance not taken")}
          </Row>
          <Row end="3" icon={FileTextIcon}>
            {t("Plans to read")}
          </Row>
          <Row end="2" icon={MessageCircleIcon}>
            {t("Messages from families")}
          </Row>
          <Row end="4" icon={EarIcon}>
            {t("Students to talk about")}
          </Row>
        </ListGroup>
      </PageSection>
      <span className="flex flex-col gap-1">
        <BigQuantity>
          {t({
            description: "How many students are here, of all counted so far.",
            message: "{here} of {all}",
            values: { all: "372", here: "356" },
          })}
        </BigQuantity>
        <span className="text-muted-foreground text-sm">{t("here today")}</span>
      </span>
    </SchoolPage>
  );
}

const GRADES = [
  { grade: 4, share: 81 },
  { grade: 5, share: 78 },
  { grade: 6, share: 61 },
  { grade: 7, share: 74 },
  { grade: 8, share: 72 },
];

const LOWEST = 61;
const PIXELS_PER_POINT = 1.8;

/** A question in someone's own words, and the numbers that answer it. */
export function AskResults() {
  const t = useExtracted("schoolDemo");

  return (
    <SchoolPage current="results" person={PRINCIPAL} who="principal">
      <PageHead
        end={
          <Button size="bar" variant="outline">
            <DownloadIcon aria-hidden="true" data-icon="inline-start" />
            {t("Export")}
          </Button>
        }
      >
        {t("Results")}
      </PageHead>
      <div className="border-input bg-card -mt-2 flex min-h-14 items-center gap-3 rounded-2xl border px-4 py-3 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_12px_32px_-16px_rgb(0_0_0/0.18)]">
        <SearchIcon aria-hidden="true" className="text-muted-foreground size-5 shrink-0" />
        <span className="text-base font-medium">
          {t("Which grade fell behind in math this term?")}
        </span>
      </div>
      <p className="text-2xl font-semibold tracking-[-0.03em]">
        {t("Grade 6, since percent began in November.")}
      </p>
      <div className="flex items-end gap-3">
        {GRADES.map(({ grade, share }) => (
          <span className="flex flex-1 flex-col gap-2" key={grade}>
            <span className="font-mono text-xs">{`${share}%`}</span>
            <span
              className={cn("rounded-lg", share === LOWEST ? "bg-success" : "bg-muted")}
              style={{ height: share * PIXELS_PER_POINT }}
            />
            <span className="text-muted-foreground text-sm whitespace-nowrap">
              {t("Grade {number}", { number: String(grade) })}
            </span>
          </span>
        ))}
      </div>
      <ListGroup>
        <Row
          end={t("{count, plural, one {# student} other {# students}}", { count: 11 })}
          icon={UsersIcon}
        >
          {t("Who’s stuck on percent")}
        </Row>
      </ListGroup>
    </SchoolPage>
  );
}
