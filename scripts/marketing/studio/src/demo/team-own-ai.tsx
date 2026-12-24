"use client";

import { DemoLearnProvider } from "@/components/demo/demo-learn-provider";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ListGroup, ListRowLeading } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { StatusMark } from "@zoonk/learn/_components/status-mark";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { LearnerBubble } from "@zoonk/ui/components/message";
import { BookOpenIcon, PhoneIcon, SparklesIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Row, TeamChildPage } from "./team-frame";
import { FINCH_HOME, MAYA } from "./team-people";

/** What an AI proposed, read once and approved by a person. */
export function ApproveCourse() {
  const t = useExtracted("teamDemo");

  const read = [
    { name: t("The day decides"), size: t("{count} screens", { count: "7" }) },
    {
      name: t("Damaged, changed their mind, or never came"),
      size: t("{count} screens", { count: "9" }),
    },
    { name: t("Say no and still help"), size: t("{count} screens", { count: "8" }) },
    { name: t("Write it on the order"), size: t("{count} screens", { count: "6" }) },
    {
      name: t("{name} wants her money back", { name: "Diane" }),
      size: t({
        description: "Beside a course's part: it's a conversation to practice.",
        message: "a conversation",
      }),
    },
  ];

  return (
    <TeamChildPage
      at="courses"
      back={t("Courses")}
      bar={
        <BottomBar>
          <BottomBarActions
            secondary={
              <Button variant="outline">
                {t({ description: "Turns down a course an AI wrote.", message: "No" })}
              </Button>
            }
          >
            <EnterButton>{t("Approve")}</EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      person={MAYA}
      title={t("Refunds after 30 days")}
    >
      <p className="text-muted-foreground flex items-center gap-2">
        <SparklesIcon aria-hidden="true" className="size-4 shrink-0" />
        {t("Your AI made this")}
      </p>
      <PageSection>
        <PageSectionTitle>{t("You read it all")}</PageSectionTitle>
        <ListGroup>
          {read.map(({ name, size }) => (
            <Row
              end={size}
              key={name}
              lead={
                <ListRowLeading>
                  <StatusMark status="done" />
                </ListRowLeading>
              }
              opens
            >
              {name}
            </Row>
          ))}
        </ListGroup>
      </PageSection>
      <PageSection>
        <PageSectionTitle>
          {t({ description: "Over who gets a course.", message: "For" })}
        </PageSectionTitle>
        <ListGroup>
          <Row
            end={<>{t("by {day}", { day: t("Fri") })}</>}
            icon={UsersIcon}
            sub={t("{count} people", { count: "12" })}
          >
            {t({ description: "A team that answers customers.", message: "Support" })}
          </Row>
        </ListGroup>
      </PageSection>
    </TeamChildPage>
  );
}

/** The company's own assistant, whichever it is. It proposes, and a person says yes. */
export function OwnAi() {
  const t = useExtracted("teamDemo");

  return (
    <DemoLearnProvider>
      <main className="bg-background text-foreground flex h-dvh flex-col gap-6 overflow-hidden px-4 pt-6">
        <LearnerBubble className="max-w-[88%]!">
          {t(
            "Our return policy changed (it’s in Drive). Make a short course for Support with a practice call at the end, and give it to them by Friday.",
          )}
        </LearnerBubble>
        <p className="text-reading leading-relaxed">
          {t(
            "I read the new policy and your notes from Monday’s meeting. The course has four short lessons and one call with a customer who wants her money back on day 41.",
          )}
        </p>
        <div className="ring-border flex flex-col gap-3 rounded-2xl p-5 ring-1 ring-inset">
          <span className="flex items-center gap-3">
            <CompanyMark className="size-7" {...FINCH_HOME} />
            <span className="text-sm font-semibold">{t("Refunds after 30 days")}</span>
          </span>
          <ListGroup>
            <Row end="4" icon={BookOpenIcon}>
              {t("Lessons")}
            </Row>
            <Row end="1" icon={PhoneIcon}>
              {t("Practice call")}
            </Row>
            <Row end={t("{count} people, by Fri", { count: "12" })} icon={UsersIcon}>
              {t({ description: "A team that answers customers.", message: "Support" })}
            </Row>
          </ListGroup>
          <Button className="mt-1 w-full" size="lg">
            {t("Read and approve in {name}", { name: "Zoonk" })}
          </Button>
        </div>
        <p className="text-muted-foreground text-sm">{t("Nobody gets it until you approve it.")}</p>
      </main>
    </DemoLearnProvider>
  );
}
