"use client";

import { TEAM_PRICES, type TeamCurrency } from "@zoonk/company-prices/team-amounts";
import {
  COMPANY_SEES,
  type CompanySees,
  ONLY_PERSON_SEES,
  type OnlyPersonSees,
} from "@zoonk/core/teams/what-company-sees";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Button } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { formatPrice } from "@zoonk/utils/currency";
import { type SupportedLocale } from "@zoonk/utils/locale";
import {
  AwardIcon,
  BookOpenIcon,
  CalendarCheckIcon,
  CircleCheckBigIcon,
  ClockIcon,
  CoffeeIcon,
  CreditCardIcon,
  DownloadIcon,
  EyeIcon,
  FileLockIcon,
  FishIcon,
  GiftIcon,
  HeadsetIcon,
  LockIcon,
  type LucideIcon,
  MapPinIcon,
  MessageCircleQuestionIcon,
  MessagesSquareIcon,
  PhoneIcon,
  PlusIcon,
  ScaleIcon,
  SendIcon,
  ShieldCheckIcon,
  SparklesIcon,
  StoreIcon,
  TargetIcon,
  UploadIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { Face } from "./brand-frame";
import {
  Chip,
  FINCH_HOME,
  Head,
  LEO,
  MAYA,
  Mark,
  NINA,
  NOAH,
  NowCard,
  Row,
  TeamPage,
  VICTOR,
} from "./team-frame";

function Time({ children }: { children: string }) {
  return (
    <span className="text-muted-foreground w-11 shrink-0 self-center font-mono text-xs tabular-nums">
      {children}
    </span>
  );
}

type Part = { label: string; state: "done" | "next" | "now" };

/** A week's days or a month's weeks: done, the one now, and what comes. */
function Parts({ parts }: { parts: readonly Part[] }) {
  return (
    <span className="flex gap-1.5">
      {parts.map(({ label, state }) => (
        <span className="flex flex-1 flex-col gap-2" key={label}>
          <span
            className={cn(
              "rounded-meter bg-surface-3 h-1.5",
              state === "done" && "bg-success",
              state === "now" && "bg-success/35",
            )}
          />
          <span
            className={cn("text-xs", state === "now" ? "font-medium" : "text-muted-foreground")}
          >
            {label}
          </span>
        </span>
      ))}
    </span>
  );
}

/** Day one: a few things, a person to meet, and one place to ask. */
export function FirstDay() {
  const t = useExtracted("teamDemo");

  return (
    <TeamPage current="today" person={NOAH}>
      <div className="flex flex-col gap-5">
        <Head>{t("Welcome, {name}", { name: "Noah" })}</Head>
        <Parts
          parts={[
            { label: t("Mon"), state: "now" },
            { label: t("Tue"), state: "next" },
            { label: t("Wed"), state: "next" },
            { label: t("Thu"), state: "next" },
            { label: t("Fri"), state: "next" },
          ]}
        />
      </div>
      <ListGroup>
        <Row icon={HeadsetIcon} lead={<Time>9:30</Time>} tail={<Mark done />}>
          {t("Get your headset from {name}", { name: "Ruth" })}
        </Row>
        <Row
          current
          icon={BookOpenIcon}
          lead={<Time>10:00</Time>}
          tail={
            <Button className="self-center" size="sm">
              {t("Start")}
            </Button>
          }
        >
          {t("How we answer customers")}
        </Row>
        <Row face={NINA.name} lead={<Time>11:00</Time>} sub={t("Your buddy")} tail={null}>
          {t("Coffee with {name}", { name: "Nina" })}
        </Row>
        <Row icon={PhoneIcon} lead={<Time>14:00</Time>} tail={null}>
          {t("Listen to three calls with {name}", { name: "Nina" })}
        </Row>
      </ListGroup>
      <div className="border-input text-muted-foreground flex h-13 items-center gap-3 rounded-2xl border px-4">
        <MessageCircleQuestionIcon aria-hidden="true" className="size-5 shrink-0" />
        {t("Ask anything. Only you see it.")}
      </div>
    </TeamPage>
  );
}

/** One new person, seen by whoever leads them. */
export function NewHire() {
  const t = useExtracted("teamDemo");

  const work = [
    { done: true, icon: BookOpenIcon, name: t("How we answer customers") },
    { done: true, icon: HeadsetIcon, name: t("Three calls beside {name}", { name: "Nina" }) },
    { done: false, icon: BookOpenIcon, name: t("Refunds after 30 days") },
  ];

  return (
    <TeamPage current="team" person={LEO}>
      <div className="flex flex-col gap-5">
        <Head back={t("My team")}>{t("{name}’s first month", { name: "Noah" })}</Head>
        <Parts
          parts={[
            { label: t("Week {number}", { number: "1" }), state: "done" },
            { label: t("Week {number}", { number: "2" }), state: "now" },
            { label: t("Week {number}", { number: "3" }), state: "next" },
            { label: t("Week {number}", { number: "4" }), state: "next" },
          ]}
        />
      </div>
      <NowCard action={t("Read it")}>
        <span className="text-xl font-semibold tracking-[-0.02em]">
          {t("{name} wants to show you a call", { name: "Noah" })}
        </span>
        <span className="text-muted-foreground text-sm">
          {t("“Where is my order?”, 4 minutes")}
        </span>
      </NowCard>
      <PageSection>
        <PageSectionTitle>{t("For you")}</PageSectionTitle>
        <ListGroup>
          <Row end={t("Fri")} icon={CoffeeIcon}>
            {t("Talk about his first week")}
          </Row>
          <Row end={t("Jan 29")} icon={UsersIcon} sub={t("You say it, after the talk")}>
            {t("Is he ready for calls?")}
          </Row>
        </ListGroup>
      </PageSection>
      <PageSection>
        <PageSectionTitle>{t("For {name}", { name: "Noah" })}</PageSectionTitle>
        <ListGroup>
          {work.map(({ done, icon, name }) => (
            <Row icon={icon} key={name} tail={<Mark done={done} />}>
              {name}
            </Row>
          ))}
        </ListGroup>
      </PageSection>
    </TeamPage>
  );
}

/** What a lead sees about one person: everything on the list, and nothing else. */
export function PersonPage() {
  const t = useExtracted("teamDemo");

  return (
    <TeamPage current="team" person={LEO}>
      <Head
        back={t("My team")}
        end={
          <Button size="bar" variant="outline">
            <PlusIcon aria-hidden="true" data-icon="inline-start" />
            {t({ description: "Gives a person a course.", message: "Give" })}
          </Button>
        }
      >
        <span className="flex items-center gap-4">
          <Face className="size-11 text-sm" name={NINA.name} />
          {NINA.name}
        </span>
      </Head>
      <PageSection>
        <PageSectionTitle>
          {t({ description: "Over the courses a company gave one person.", message: "Given" })}
        </PageSectionTitle>
        <ListGroup>
          <Row end={t("by Jan 15")} icon={ShieldCheckIcon} tail={null}>
            {t("Harassment at work")}
          </Row>
          <Row end={t("passed Jan 5")} icon={BookOpenIcon} tail={<Mark done />}>
            {t("Refunds after 30 days")}
          </Row>
          <Row end={t("finished Nov 12")} icon={BookOpenIcon} tail={<Mark done />}>
            {t("How we answer customers")}
          </Row>
        </ListGroup>
      </PageSection>
      <PageSection>
        <PageSectionTitle>{t("The call {name} picked for you", { name: "Nina" })}</PageSectionTitle>
        <ListGroup>
          <Row end={t("{count} min", { count: "4" })} icon={PhoneIcon}>
            {t("The sofa arrived torn")}
          </Row>
        </ListGroup>
      </PageSection>
      <PageSection>
        <PageSectionTitle>{t("Certificates")}</PageSectionTitle>
        <ListGroup>
          <Row end={t("until Sep 2028")} icon={AwardIcon}>
            {t("First aid")}
          </Row>
        </ListGroup>
      </PageSection>
      <ListGroup>
        <Row icon={LockIcon} tail={null}>
          {t("Her wrong answers and other calls stay hers")}
        </Row>
      </ListGroup>
    </TeamPage>
  );
}

function SeenList({
  icon: Icon,
  rows,
  title,
}: {
  icon: LucideIcon;
  rows: readonly { icon: LucideIcon; words: string }[];
  title: string;
}) {
  return (
    <PageSection>
      <span className="flex items-center gap-2">
        <Icon aria-hidden="true" className="size-5" />
        <PageSectionTitle className="text-base!">{title}</PageSectionTitle>
      </span>
      <ListGroup>
        {rows.map(({ icon, words }) => (
          <Row icon={icon} key={words} tail={null}>
            {words}
          </Row>
        ))}
      </ListGroup>
    </PageSection>
  );
}

/** What a person reads before their first course. */
export function WhatTheySee() {
  const t = useExtracted("teamDemo");

  const company: Record<CompanySees, { icon: LucideIcon; words: string }> = {
    given: {
      icon: CalendarCheckIcon,
      words: t("What they gave you, the day you start and the day you finish"),
    },
    minutes: { icon: ClockIcon, words: t("Paid minutes, the same for everyone who finishes") },
    proof: { icon: AwardIcon, words: t("Signatures and certificates they asked for") },
    sent: { icon: SendIcon, words: t("A question you send, or a practice you pick to show") },
    teamLevel: { icon: UsersIcon, words: t("How five people or more are doing, never who") },
    tests: {
      icon: CircleCheckBigIcon,
      words: t("“Passed” or “not yet”, when they call it a test"),
    },
  };

  const person: Record<OnlyPersonSees, { icon: LucideIcon; words: string }> = {
    answers: { icon: BookOpenIcon, words: t("Your answers, and what you got wrong") },
    ownLearning: { icon: TargetIcon, words: t("What you learn for yourself") },
    practice: { icon: MessagesSquareIcon, words: t("Everything you said in practice") },
    questions: { icon: MessageCircleQuestionIcon, words: t("What you ask the app") },
  };

  return (
    <TeamPage current="today" person={NINA}>
      <Head back={NINA.name}>{t("What {name} sees", { name: FINCH_HOME.name })}</Head>
      <SeenList icon={EyeIcon} rows={COMPANY_SEES.map((id) => company[id])} title={t("They see")} />
      <SeenList
        icon={LockIcon}
        rows={ONLY_PERSON_SEES.map((id) => person[id])}
        title={t("Only you")}
      />
    </TeamPage>
  );
}

/** Where most readers of each language pay. */
const BILL_CURRENCY: Partial<Record<SupportedLocale, TeamCurrency>> = {
  de: "eur",
  es: "mxn",
  fr: "eur",
  it: "eur",
  pt: "brl",
};

const UNIT = 100;

/** This month's use, and what the two before it came to, counted in what one person costs. */
const BILL = { calls: 41, chats: 150, lessons: 42, people: 148 };
const EARLIER = { december: 189.8, november: 43.2 };

function useBillPrice() {
  const locale = useAppLocale();
  const currency = BILL_CURRENCY[locale] ?? "usd";

  return {
    prices: TEAM_PRICES[currency],
    write: (cents: number) => formatPrice(Math.round(cents / UNIT) * UNIT, currency, locale),
    writeExact: (cents: number) => formatPrice(cents, currency, locale),
  };
}

function PastBill({
  children,
  people,
  total,
}: {
  children: string;
  people: string;
  total: string;
}) {
  return (
    <Row
      tail={
        <span className="flex items-center gap-4 self-center font-mono text-xs">
          <span className="text-muted-foreground">{people}</span>
          <span className="min-w-12 text-right">{total}</span>
          <DownloadIcon aria-hidden="true" className="text-muted-foreground size-4" />
        </span>
      }
    >
      {children}
    </Row>
  );
}

export function BillingPage() {
  const t = useExtracted("teamDemo");
  const { prices, write, writeExact } = useBillPrice();
  const people = BILL.people * prices.person;
  const ai = BILL.lessons * prices.lesson + BILL.calls * prices.call + BILL.chats * prices.chat;

  return (
    <TeamPage current="more" person={VICTOR}>
      <Head back={t("Settings")}>{t("Plan and bills")}</Head>
      <span className="flex flex-col gap-1">
        <BigQuantity>{write(people + ai)}</BigQuantity>
        <span className="text-muted-foreground text-sm">{t("so far in January")}</span>
      </span>
      <ListGroup>
        <Row
          end={write(people)}
          icon={UsersIcon}
          sub={t("{price} each", { price: writeExact(prices.person) })}
        >
          {t("{count} people", { count: String(BILL.people) })}
        </Row>
        <Row
          end={write(ai)}
          icon={SparklesIcon}
          sub={t("{lessons} new lessons, {calls} practice calls, and chats", {
            calls: String(BILL.calls),
            lessons: String(BILL.lessons),
          })}
        >
          {t("The AI they used")}
        </Row>
      </ListGroup>
      <PageSection>
        <PageSectionTitle>{t("Bills")}</PageSectionTitle>
        <ListGroup>
          <PastBill
            people={t("{count} people", { count: "148" })}
            total={write(EARLIER.december * prices.person)}
          >
            {t("December")}
          </PastBill>
          <PastBill
            people={t("{count} people", { count: "48" })}
            total={write(EARLIER.november * prices.person)}
          >
            {t("November")}
          </PastBill>
          <PastBill people={t("Just {name}", { name: "Maya" })} total={write(0)}>
            {t("October")}
          </PastBill>
        </ListGroup>
      </PageSection>
    </TeamPage>
  );
}

/** Mandatory training, already written: pick one, change it, or bring your own. */
export function RequiredLibrary() {
  const t = useExtracted("teamDemo");

  return (
    <TeamPage current="more" person={MAYA}>
      <Head
        back={t({
          description: "The page of training a law or the company makes everybody do.",
          message: "Required",
        })}
      >
        {t("Ready to give")}
      </Head>
      <span className="flex flex-wrap gap-2">
        <Chip icon={MapPinIcon} on>
          {t("New York")}
        </Chip>
        <Chip>{t("Brazil")}</Chip>
        <Chip>{t("All places")}</Chip>
      </span>
      <PageSection>
        <PageSectionTitle>{t("New York asks for these")}</PageSectionTitle>
        <ListGroup>
          <Row end={t("6 lessons")} icon={ShieldCheckIcon} sub={t("Everyone, every year")}>
            {t("Harassment at work")}
          </Row>
          <Row end={t("4 lessons")} icon={StoreIcon} sub={t("Shops, every year")}>
            {t("Violence in shops")}
          </Row>
        </ListGroup>
      </PageSection>
      <PageSection>
        <PageSectionTitle>{t("Most companies add these")}</PageSectionTitle>
        <ListGroup>
          <Row end={t("4 lessons")} icon={FishIcon}>
            {t("Phishing and passwords")}
          </Row>
          <Row end={t("5 lessons")} icon={FileLockIcon}>
            {t("Customers’ data")}
          </Row>
          <Row end={t("3 lessons")} icon={CreditCardIcon}>
            {t("Card payments")}
          </Row>
          <Row end={t("4 lessons")} icon={SparklesIcon}>
            {t("Using AI at work")}
          </Row>
          <Row end={t("3 lessons")} icon={GiftIcon}>
            {t("Gifts and bribes")}
          </Row>
        </ListGroup>
      </PageSection>
      <ListGroup>
        <Row icon={UploadIcon}>{t("Bring your own")}</Row>
      </ListGroup>
    </TeamPage>
  );
}

const TRAINED = { all: 148, done: 141 };

/** One requirement: each thing the law asks, and the lesson where it is. */
export function RequiredCourse() {
  const t = useExtracted("teamDemo");
  const lesson = (number: string) => t("lesson {number}", { number });

  const asks: { asks: string; where: string }[] = [
    { asks: t("What harassment is"), where: lesson("1") },
    { asks: t("Examples"), where: t("lessons 2, 3") },
    { asks: t("The laws, and what a victim can get"), where: lesson("4") },
    { asks: t("Where to complain"), where: lesson("5") },
    { asks: t("What managers must do"), where: lesson("6") },
    { asks: t("Questions to answer"), where: t("all lessons") },
    { asks: t("Your policy, in writing"), where: t("signed") },
  ];

  const lead: ReactNode = <Mark done />;

  return (
    <TeamPage current="more" person={MAYA}>
      <Head
        back={t({
          description: "The page of training a law or the company makes everybody do.",
          message: "Required",
        })}
        end={
          <Button size="bar" variant="outline">
            <DownloadIcon aria-hidden="true" data-icon="inline-start" />
            {t("Proof")}
          </Button>
        }
      >
        {t("Harassment at work")}
      </Head>
      <div className="flex flex-col gap-4">
        <BigQuantity>
          {t("{done} of {all} people", { all: String(TRAINED.all), done: String(TRAINED.done) })}
        </BigQuantity>
        <Meter className="h-2">
          <MeterFill className="bg-success" share={TRAINED.done / TRAINED.all} />
        </Meter>
      </div>
      <PageSection>
        <PageSectionHeader>
          <PageSectionTitle>{t("What New York asks")}</PageSectionTitle>
          <PageSectionDetail>
            {t("{done} of {all}", { all: String(asks.length), done: String(asks.length) })}
          </PageSectionDetail>
        </PageSectionHeader>
        <ListGroup>
          {asks.map((item) => (
            <Row end={item.where} key={item.asks} lead={lead}>
              {item.asks}
            </Row>
          ))}
        </ListGroup>
      </PageSection>
      <ListGroup>
        <Row end="Labor Law 201-g" icon={ScaleIcon}>
          {t("Read the law")}
        </Row>
      </ListGroup>
    </TeamPage>
  );
}
