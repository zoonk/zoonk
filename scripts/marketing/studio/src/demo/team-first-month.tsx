"use client";

import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import {
  BookOpenIcon,
  CoffeeIcon,
  HeadsetIcon,
  MessageCircleQuestionIcon,
  PhoneIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { LEO, Mark, NINA, NOAH, PageHead, Row, TeamPage } from "./team-frame";
import { NowCard } from "./team-parts";

function Time({ at }: { at: string }) {
  return (
    <span className="text-muted-foreground w-11 shrink-0 self-center font-mono text-xs tabular-nums">
      {at}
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
        <PageHead>{t("Welcome, {name}", { name: "Noah" })}</PageHead>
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
        <Row icon={HeadsetIcon} lead={<Time at="9:30" />} tail={<Mark done />}>
          {t("Get your headset from {name}", { name: "Ruth" })}
        </Row>
        <Row
          current
          icon={BookOpenIcon}
          lead={<Time at="10:00" />}
          tail={
            <Button className="self-center" size="sm">
              {t("Start")}
            </Button>
          }
        >
          {t("How we answer customers")}
        </Row>
        <Row face={NINA.name} lead={<Time at="11:00" />} sub={t("Your buddy")} tail={null}>
          {t("Coffee with {name}", { name: "Nina" })}
        </Row>
        <Row icon={PhoneIcon} lead={<Time at="14:00" />} tail={null}>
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
        <PageHead back={t("My team")}>{t("{name}’s first month", { name: "Noah" })}</PageHead>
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
