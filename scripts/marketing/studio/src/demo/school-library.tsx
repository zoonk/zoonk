"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import {
  BookOpenIcon,
  ListChecksIcon,
  PresentationIcon,
  PrinterIcon,
  ScissorsIcon,
  SearchIcon,
  TabletSmartphoneIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { PageHead, PrintButton, Row, type SchoolId, SchoolPage, SkillBar } from "./school-frame";

const TEACHER = "Grace Lin";

const TYPED = "6.RP.A.3";

/** A code typed in the library, and what it finds. */
export function LibraryTyped() {
  const t = useExtracted("schoolDemo");

  const found = [
    { code: "6.RP.A.3a", name: t("Tables of equal ratios") },
    { code: "6.RP.A.3b", name: t("Prices and speeds") },
    { code: "6.RP.A.3c", name: t("Percent of a number") },
    { code: "6.RP.A.3d", name: t("Change one unit into another") },
  ];

  return (
    <SchoolPage current="library" person={TEACHER}>
      <PageHead>{t("Library")}</PageHead>
      <div className="border-input bg-card -mt-2 flex h-14 w-full shrink-0 items-center gap-3 rounded-2xl border px-4 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_12px_32px_-16px_rgb(0_0_0/0.18)]">
        <SearchIcon aria-hidden="true" className="text-muted-foreground size-5 shrink-0" />
        <span className="flex items-center text-lg font-medium">
          {TYPED}
          <span className="bg-foreground ml-0.5 h-6 w-px" />
        </span>
      </div>
      <ListGroup>
        {found.map(({ code, name }) => (
          <Row
            key={code}
            lead={<span className="w-20 shrink-0 self-center font-mono text-xs">{code}</span>}
          >
            {name}
          </Row>
        ))}
      </ListGroup>
    </SchoolPage>
  );
}

type Ready = { activity: string; check: string; lesson: string; sheet: string };

function CodeReady({
  action,
  back,
  code,
  known,
  knownTitle,
  official,
  person,
  ready,
  readyTitle,
  school,
  sizes,
  title,
}: {
  action: string;
  back: string;
  code: string;
  known: readonly { name: string; share: number }[];
  knownTitle: string;
  /** The curriculum's own words, only where it lets them be shown. */
  official?: string;
  person: string;
  ready: Ready;
  readyTitle: string;
  school: SchoolId;
  sizes: Ready;
  title: string;
}) {
  return (
    <SchoolPage
      action={<EnterButton className="w-full">{action}</EnterButton>}
      current="library"
      person={person}
      schools={[school]}
    >
      <PageHead back={back}>{title}</PageHead>
      <div className="border-foreground/15 -mt-2 flex flex-col gap-2 border-l-2 pl-4">
        <span className="font-mono text-xs">{code}</span>
        {official && <p className="text-base leading-6">{official}</p>}
      </div>
      <PageSection>
        <PageSectionTitle>{readyTitle}</PageSectionTitle>
        <ListGroup>
          <Row end={sizes.lesson} icon={BookOpenIcon}>
            {ready.lesson}
          </Row>
          <Row end={sizes.activity} icon={ScissorsIcon}>
            {ready.activity}
          </Row>
          <Row end={sizes.sheet} icon={PrinterIcon}>
            {ready.sheet}
          </Row>
          <Row end={sizes.check} icon={ListChecksIcon}>
            {ready.check}
          </Row>
        </ListGroup>
      </PageSection>
      <PageSection className="gap-4">
        <PageSectionTitle>{knownTitle}</PageSectionTitle>
        {known.map((skill) => (
          <SkillBar key={skill.name} {...skill} />
        ))}
      </PageSection>
    </SchoolPage>
  );
}

/** A class ready to teach, from one code. */
export function CodeUs() {
  const t = useExtracted("schoolDemo");

  return (
    <CodeReady
      action={t("Plan it for {name}", { name: "6A" })}
      back={t("Library")}
      code="6.RP.A.3a"
      known={[
        { name: t("What a ratio says"), share: 0.92 },
        { name: t("What one costs"), share: 0.71 },
        { name: t("Multiplication tables"), share: 0.64 },
      ]}
      knownTitle={t({
        description:
          "In a drawn screen: how much a class (6A) knows of what comes before a lesson.",
        message: "{name} so far",
        values: { name: "6A" },
      })}
      person={TEACHER}
      ready={{
        activity: t("Mix it by hand"),
        check: t("Quick check"),
        lesson: t("Paint that matches"),
        sheet: t("Which mixes match?"),
      }}
      readyTitle={t("Ready to use")}
      school="riverbend"
      sizes={{
        activity: t("{count, plural, one {# min} other {# min}}", { count: 25 }),
        check: t("{count, plural, one {# question} other {# questions}}", { count: 5 }),
        lesson: t("{count, plural, one {# min} other {# min}}", { count: 12 }),
        sheet: t("{count, plural, one {# page} other {# pages}}", { count: 2 }),
      }}
      title={t("Tables of equal ratios")}
    />
  );
}

/** A school in Brazil works in Portuguese whatever language the page is read in. */
const BRAZIL = {
  action: "Planejar para o 6º A",
  back: "Biblioteca",
  code: "EF06MA07",
  known: [
    { name: "Fração de uma quantidade", share: 0.88 },
    { name: "Tabuada", share: 0.61 },
  ],
  knownTitle: "O 6º A até aqui",
  official:
    "Compreender, comparar e ordenar frações associadas às ideias de partes de inteiros e resultado de divisão, identificando frações equivalentes.",
  person: "Marina Alves",
  ready: {
    activity: "Dobrar tiras de papel",
    check: "Teste rápido",
    lesson: "A mesma fatia, outro nome",
    sheet: "Qual fração é maior?",
  },
  readyTitle: "Pronto para usar",
  school: "aguas",
  sizes: { activity: "25 min", check: "5 questões", lesson: "12 min", sheet: "2 páginas" },
  title: "Frações do mesmo tamanho",
} as const;

export function CodeBr() {
  return <CodeReady {...BRAZIL} />;
}

const ROW_HEIGHT = 44;
const PIXELS_PER_MINUTE = 5;

/** One class, step by step, ready to print. */
export function ClassPlan() {
  const t = useExtracted("schoolDemo");

  const steps = [
    {
      icon: PresentationIcon,
      minutes: 5,
      name: t("Which green is this?"),
      say: t("Two mixes on the board. Everyone holds up a card."),
    },
    {
      icon: ScissorsIcon,
      minutes: 15,
      name: t("Mix it by hand"),
      say: t("In pairs, build three mixes that make the same green."),
    },
    {
      icon: TabletSmartphoneIcon,
      minutes: 20,
      name: t("Paint that matches"),
      say: t("The lesson, on one tablet per pair."),
    },
    { icon: ListChecksIcon, minutes: 10, name: t("Quick check"), say: t("Five questions, alone.") },
  ];

  return (
    <SchoolPage
      action={<EnterButton className="w-full">{t("Save to Thursday")}</EnterButton>}
      current="library"
      person={TEACHER}
    >
      <PageHead back={t("Tables of equal ratios")} end={<PrintButton />}>
        {t({
          description: "In a drawn screen: the title of a class's plan. 6A is the class.",
          message: "6A, Thursday at 9:00",
        })}
      </PageHead>
      <ol className="flex flex-col gap-1.5">
        {steps.map(({ icon: Icon, minutes, name, say }) => (
          <li
            className="bg-muted/60 flex items-start gap-3 rounded-xl p-4"
            key={name}
            style={{ minHeight: ROW_HEIGHT + minutes * PIXELS_PER_MINUTE }}
          >
            <Icon aria-hidden="true" className="text-muted-foreground mt-0.5 size-4 shrink-0" />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-sm font-medium">{name}</span>
              <span className="text-muted-foreground text-sm">{say}</span>
            </span>
            <span className="text-muted-foreground font-mono text-xs leading-5 whitespace-nowrap">
              {t("{count, plural, one {# min} other {# min}}", { count: minutes })}
            </span>
          </li>
        ))}
      </ol>
    </SchoolPage>
  );
}
