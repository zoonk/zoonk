"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { Button } from "@zoonk/ui/components/button";
import { LockIcon, PencilIcon, PhoneIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Face } from "./brand-frame";
import { DemoHost } from "./demo-host";
import { Chip, MAYA, Mark, PageHead, Row, TeamPage } from "./team-frame";
import { useSofaGoals } from "./team-goals";

const CUSTOMER = "Diane Foster";
const COWORKER = "Rafa";

/** A customer on one page: what she wants, what she hides, when she leaves. */
export function SituationPage() {
  const t = useExtracted("teamDemo");

  const parts = [
    { name: t("She wants"), words: t("A sofa in her house before Saturday.") },
    {
      name: t("She won’t say, unless you ask"),
      words: t("Her mother turns eighty. She has already picked another sofa from another shop."),
    },
    { name: t("Her limit"), words: t("Friday evening. After that she wants her money back.") },
    {
      name: t("What makes it worse"),
      words: t(
        "“Unfortunately”. A second sorry with nothing after it. Being asked for the order number again.",
      ),
    },
    {
      name: t("You can offer"),
      words: t("A new one in ten days, or the one on display by Friday. She pays nothing."),
    },
  ];

  return (
    <TeamPage
      action={
        <>
          <Button size="lg" variant="outline">
            <PhoneIcon aria-hidden="true" data-icon="inline-start" />
            {t("Call her")}
          </Button>
          <EnterButton className="w-full">{t("Give it to Support")}</EnterButton>
        </>
      }
      current="practice"
      person={MAYA}
    >
      <PageHead back={t("Practice")}>{t("The sofa arrived torn")}</PageHead>
      <div className="flex flex-col gap-6">
        <span className="flex items-center gap-4">
          <Face className="size-14 text-lg" name={CUSTOMER} />
          <span className="flex flex-col">
            <span className="text-lg font-semibold tracking-[-0.02em]">{CUSTOMER}</span>
            <span className="text-muted-foreground text-sm">
              {t("{age}, in a hurry, not rude", { age: "58" })}
            </span>
          </span>
        </span>
        <dl className="flex flex-col">
          {parts.map(({ name, words }) => (
            <div className="border-border flex items-start gap-6 border-t py-4" key={name}>
              <div className="flex flex-1 flex-col gap-1">
                <dt className="text-muted-foreground text-sm">{name}</dt>
                <dd className="leading-7">{words}</dd>
              </div>
              <PencilIcon aria-hidden="true" className="text-muted-foreground mt-1 size-4" />
            </div>
          ))}
        </dl>
      </div>
    </TeamPage>
  );
}

/** Something real, coming up, that nobody else sees. */
export function OwnSituation() {
  const t = useExtracted("teamDemo");

  return (
    <DemoHost fullScreen>
      <TaskFrame
        exitHref="#"
        footer={
          <EnterButton className="flex-1" size="xl">
            {t("Start")}
          </EnterButton>
        }
        headerTitle={t("Practice")}
      >
        <header className="flex flex-col gap-3">
          <Eyebrow>
            {t({ description: "Over a practice a person made for themselves.", message: "Yours" })}
          </Eyebrow>
          <h1 className="text-title text-balance">
            {t("Tell {name} he didn’t get the job", { name: COWORKER })}
          </h1>
        </header>
        <span className="flex items-center gap-3.5">
          <Face className="size-12 text-base" name={COWORKER} />
          <span className="flex flex-col">
            <span className="font-medium">{COWORKER}</span>
            <span className="text-muted-foreground text-sm">{t("Two years on your team")}</span>
          </span>
        </span>
        <PageSection className="gap-2.5">
          <PageSectionTitle>{t("How do you think he’ll take it?")}</PageSectionTitle>
          <span className="flex flex-wrap gap-2">
            <Chip>{t({ description: "How a man may take bad news.", message: "Quiet" })}</Chip>
            <Chip on>{t({ description: "How a man may take bad news.", message: "Hurt" })}</Chip>
            <Chip>{t({ description: "How a man may take bad news.", message: "Angry" })}</Chip>
            <Chip>{t("He expects it")}</Chip>
          </span>
        </PageSection>
        <PageSection className="gap-2.5">
          <PageSectionTitle>{t("What can you offer?")}</PageSectionTitle>
          <span className="border-input min-h-24 rounded-xl border p-3.5 text-base">
            {t("Lead the Albany project. We talk about the role again in June.")}
          </span>
        </PageSection>
        <span className="text-muted-foreground flex items-center gap-2 text-sm">
          <LockIcon aria-hidden="true" className="size-4 shrink-0" />
          {t("Only you see this")}
        </span>
      </TaskFrame>
    </DemoHost>
  );
}

/** Two people, one phone each: this one plays the customer and has her secrets. */
export function ColleaguePlays() {
  const t = useExtracted("teamDemo");

  const cues = [
    { what: t("Second call today"), when: t("You start annoyed") },
    { what: t("Saturday, your mother turns eighty"), when: t("If she asks when you need it") },
    { what: t("“That doesn’t help me”"), when: t("If she only says sorry") },
    {
      what: t("Ask if people sat on it, then say yes"),
      when: t("If she offers the one on display"),
    },
    { what: t("Hang up"), when: t("If she promises next week") },
  ];

  return (
    <DemoHost fullScreen>
      <TaskFrame
        exitHref="#"
        footer={
          <EnterButton className="flex-1" size="xl">
            {t("Hang up")}
          </EnterButton>
        }
        headerTitle={t("You’re {name}", { name: "Diane" })}
      >
        <header className="flex flex-col gap-3">
          <Eyebrow>{t("Don’t show {name}", { name: "Nina" })}</Eyebrow>
          <h1 className="text-title text-balance">{t("You want a sofa by Saturday")}</h1>
        </header>
        <ListGroup>
          {cues.map(({ what, when }) => (
            <Row key={when} sub={what} tail={null}>
              {when}
            </Row>
          ))}
        </ListGroup>
      </TaskFrame>
    </DemoHost>
  );
}

export function ColleagueAnswers() {
  const t = useExtracted("teamDemo");

  return (
    <DemoHost fullScreen>
      <TaskFrame
        exitHref="#"
        footer={
          <EnterButton className="flex-1" size="xl">
            {t("We’re done")}
          </EnterButton>
        }
        headerTitle={t("With {name}", { name: "Leo" })}
      >
        <header className="flex flex-col gap-3">
          <Eyebrow>{t("{name} is {customer}", { customer: "Diane", name: "Leo" })}</Eyebrow>
          <h1 className="text-title text-balance">{t("The sofa arrived torn")}</h1>
        </header>
        <p>
          {t(
            "A new one takes ten days. The shop has the same one on display, and a driver free on Friday.",
          )}
        </p>
        <PageSection>
          <PageSectionTitle>{t("Tick these together")}</PageSectionTitle>
          <ListGroup>
            {useSofaGoals().map((goal, index) => (
              <Row key={goal} lead={<Mark done={index === 0} />} tail={null}>
                {goal}
              </Row>
            ))}
          </ListGroup>
        </PageSection>
      </TaskFrame>
    </DemoHost>
  );
}
