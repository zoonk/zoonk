"use client";

import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle, PageTitle } from "@zoonk/learn/_components/page";
import {
  BugIcon,
  FileTextIcon,
  GaugeIcon,
  LinkIcon,
  type LucideIcon,
  MessageSquareReplyIcon,
  WrenchIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { type StandIn } from "../../../../../apps/brands/src/lib/stand-ins";
import { ProblemBox, SiteFrame, StepFrame } from "./brand-frame";
import { CoffeeCup, RobotReach, TwoCities } from "./brand-pieces";

function CompanyPage({
  box,
  children,
  company,
  question,
}: {
  box: ReactNode;
  children?: ReactNode;
  company: StandIn;
  question: string;
}) {
  return (
    <SiteFrame company={company}>
      <main className="flex flex-1 flex-col px-4 pt-12">
        <h1 className="text-center text-[2rem] leading-[1.1] font-semibold tracking-[-0.035em] text-balance">
          {question}
        </h1>
        <div className="mt-8">{box}</div>
        {children}
      </main>
    </SiteFrame>
  );
}

export function RoasteryPage() {
  const t = useExtracted("brandDemo");

  return (
    <CompanyPage
      box={<ProblemBox example={t("make iced coffee that isn’t watery…")} label={t("I want to")} />}
      company="roastery"
      question={t("What do you want your coffee to taste like?")}
    >
      <CoffeeCup />
    </CompanyPage>
  );
}

export function RobotsPage() {
  const t = useExtracted("brandDemo");

  return (
    <CompanyPage
      box={<ProblemBox example={t("load a machine overnight…")} label={t("I want to")} />}
      company="robots"
      question={t("What do you want to automate?")}
    >
      <RobotReach />
    </CompanyPage>
  );
}

export function BookingPage() {
  const t = useExtracted("brandDemo");

  return (
    <CompanyPage
      box={<ProblemBox example={t("get paid before every call…")} label={t("I want to")} />}
      company="booking"
      question={t("What do you want to schedule?")}
    >
      <TwoCities />
    </CompanyPage>
  );
}

export function BikesPage() {
  const t = useExtracted("brandDemo");

  return (
    <CompanyPage
      box={
        <ProblemBox
          label={t("I want to")}
          photo={t({ description: "A photo's file name.", message: "my-chain.jpg" })}
          typed={t("stop my chain slipping on hills")}
        />
      }
      company="bikes"
      question={t("What do you want to fix?")}
    />
  );
}

function Fact({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className="flex flex-col gap-1 border-t py-3.5 first:border-t-0 first:pt-0">
      <span className="text-muted-foreground text-sm leading-6">{label}</span>
      <span className="text-base leading-6 font-medium">{children}</span>
    </div>
  );
}

function StepSection({ children, title }: { children: ReactNode; title: string }) {
  return (
    <PageSection className="mt-10">
      <PageSectionTitle className="text-base">{title}</PageSectionTitle>
      <ListGroup>{children}</ListGroup>
    </PageSection>
  );
}

function ProductRow({ icon: Icon, name, why }: { icon: LucideIcon; name: string; why: string }) {
  return (
    <ListRow>
      <ListRowLeading>
        <span className="bg-muted flex size-10 items-center justify-center rounded-[22%]">
          <Icon aria-hidden="true" className="size-[45%]" />
        </span>
      </ListRowLeading>
      <ListRowContent className="py-3">
        <ListRowTitle className="text-base">{name}</ListRowTitle>
        <ListRowDescription className="text-sm">{why}</ListRowDescription>
      </ListRowContent>
    </ListRow>
  );
}

export function BikeUnderstood() {
  const t = useExtracted("brandDemo");

  return (
    <StepFrame company="bikes">
      <PageTitle variant="headline">{t("Here’s what we understood")}</PageTitle>
      <div className="mt-8">
        <Fact label={t("Your goal")}>{t("Stop the chain slipping on hills")}</Fact>
        <Fact label={t("Your photo")}>
          {t({
            description: "What was read from a photo of a bike's chain and gears.",
            message: "The middle ring looks worn",
          })}
        </Fact>
      </div>
      <StepSection title={t("What will help")}>
        <ProductRow icon={GaugeIcon} name={t("Chain checker")} why={t("See how worn it is")} />
        <ProductRow
          icon={LinkIcon}
          name={t("A new chain")}
          why={t("Pick one that fits your gears")}
        />
        <ProductRow icon={WrenchIcon} name={t("Chain tool")} why={t("Swap it at home")} />
      </StepSection>
    </StepFrame>
  );
}

function DutyRow({ children, icon: Icon }: { children: ReactNode; icon: LucideIcon }) {
  return (
    <ListRow>
      <ListRowIcon>
        <Icon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{children}</ListRowTitle>
      </ListRowContent>
    </ListRow>
  );
}

export function JobOpening() {
  const t = useExtracted("brandDemo");

  return (
    <StepFrame company="company">
      <PageTitle variant="headline">{t("Developer Support Engineer")}</PageTitle>
      <div className="mt-8">
        <Fact label={t({ description: "Where a job is done.", message: "Where" })}>
          {t({ description: "A job done from home.", message: "Remote" })}
        </Fact>
        <Fact label={t({ description: "The team a job is in.", message: "Team" })}>
          {t({ description: "A company's customer support team.", message: "Support" })}
        </Fact>
      </div>
      <StepSection title={t("What you’d do")}>
        <DutyRow icon={MessageSquareReplyIcon}>{t("Answer app developers")}</DutyRow>
        <DutyRow icon={BugIcon}>{t("Find out why a purchase failed")}</DutyRow>
        <DutyRow icon={FileTextIcon}>{t("Turn answers into docs")}</DutyRow>
      </StepSection>
    </StepFrame>
  );
}
