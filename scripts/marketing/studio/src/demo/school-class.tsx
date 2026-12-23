"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { cn } from "@zoonk/ui/lib/utils";
import {
  CheckIcon,
  ClipboardListIcon,
  ClockIcon,
  MessageCircleIcon,
  ScanLineIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { Face } from "./brand-frame";
import { AnswerBars, PageHead, PrintButton, Row, SchoolPage, SkillBar } from "./school-frame";

const STUDENT = "Farah Aziz";

const TEACHER = "Grace Lin";

const CLASS = [
  "Ava Brooks",
  "Ben Carter",
  "Camila Reyes",
  "Daniel Kim",
  "Ella Novak",
  "Farah Aziz",
  "Gabriel Souza",
  "Hana Sato",
  "Isaac Bloom",
  "Jada Miles",
  "Kofi Mensah",
  "Layla Haddad",
  "Mateo Cruz",
  "Nina Petrov",
  "Omar Khan",
  "Priya Nair",
  "Quinn Hale",
  "Rosa Duarte",
  "Sam Webb",
  "Theo Martin",
  "Uma Verma",
  "Victor Cole",
  "Wren West",
  "Yusuf Demir",
];

const AWAY = new Set(["Ben Carter", "Rosa Duarte"]);
const LATE = "Omar Khan";
const TOLD = "Rosa Duarte";

function RollFace({ name }: { name: string }) {
  const away = AWAY.has(name);

  return (
    <li
      className={cn(
        "relative flex flex-col items-center gap-1 rounded-xl px-1 py-2",
        away ? "bg-foreground text-background" : "bg-muted/60",
        name === LATE && "ring-foreground bg-background ring-2 ring-inset",
      )}
    >
      <Face className={away ? "bg-background/15 text-background" : "bg-background"} name={name} />
      <span className="text-xs leading-4 font-medium">{name.split(" ")[0]}</span>
      {name === LATE && (
        <ClockIcon aria-hidden="true" className="absolute top-1.5 right-1.5 size-3.5" />
      )}
      {name === TOLD && (
        <MessageCircleIcon aria-hidden="true" className="absolute top-1.5 right-1.5 size-3.5" />
      )}
    </li>
  );
}

/** Everyone starts as here; a tap marks who isn't. */
export function Attendance() {
  const t = useExtracted("schoolDemo");

  return (
    <SchoolPage
      action={<EnterButton className="w-full">{t("Done")}</EnterButton>}
      current="today"
      person={TEACHER}
    >
      <PageHead
        back={t("Today")}
        end={
          <BigQuantity className="whitespace-nowrap">
            {t({
              description: "How many students are here, of all in the class.",
              message: "{here} of {all}",
              values: { all: String(CLASS.length), here: String(CLASS.length - AWAY.size) },
            })}
          </BigQuantity>
        }
      >
        {t("Who’s missing?")}
      </PageHead>
      <ul className="-mt-2 grid grid-cols-4 gap-1.5">
        {CLASS.map((name) => (
          <RollFace key={name} name={name} />
        ))}
      </ul>
    </SchoolPage>
  );
}

/** What to teach again, first. */
export function TestResults() {
  const t = useExtracted("schoolDemo");

  return (
    <SchoolPage
      action={<EnterButton className="w-full">{t("Teach it again")}</EnterButton>}
      current="classes"
      person={TEACHER}
    >
      <PageHead back="6A" end={<PrintButton />}>
        {t("Ratios test")}
      </PageHead>
      <PageSection className="gap-4">
        <PageSectionTitle>{t("Most missed")}</PageSectionTitle>
        <div className="bg-muted/60 flex flex-col gap-5 rounded-2xl p-5">
          <p className="text-lg leading-7 font-medium">
            {t("18 of 24 students walk to school. What percent is that?")}
          </p>
          <AnswerBars
            answers={[
              { count: 9, label: "75%", right: true },
              { count: 11, label: "18%" },
              { count: 3, label: "42%" },
              { count: 1, label: "24%" },
            ]}
            onCard
          />
        </div>
      </PageSection>
      <PageSection className="gap-4">
        <PageSectionTitle>{t("By skill")}</PageSectionTitle>
        <SkillBar name={t("Tables of equal ratios")} share={0.88} />
        <SkillBar name={t("Percent of a number")} share={0.46} />
        <SkillBar name={t("Prices and speeds")} share={0.74} />
      </PageSection>
    </SchoolPage>
  );
}

/** A comment written from the term's record, which it shows. */
export function ReportComment() {
  const t = useExtracted("schoolDemo");

  return (
    <SchoolPage
      action={<EnterButton className="w-full">{t("Looks right")}</EnterButton>}
      current="classes"
      person={TEACHER}
    >
      <PageHead back="6A">{t("Term 2 reports")}</PageHead>
      <div className="flex flex-col gap-5">
        <span className="flex items-center gap-3.5">
          <Face className="size-11 text-sm" name={STUDENT} />
          <span className="text-lg font-semibold tracking-[-0.02em]">{STUDENT}</span>
        </span>
        <p className="ring-border rounded-2xl p-5 text-base leading-7 ring-1 ring-inset">
          {t({
            description:
              "In a drawn screen: a teacher's comment on a student's report. Farah is a girl's name.",
            message:
              "Farah works out ratios quickly and explains her steps out loud, which helps her table. In January she stopped mixing up “per” and “percent”. Next term we’ll practice percent problems with more than one step.",
          })}
        </p>
      </div>
      <PageSection>
        <PageSectionTitle>{t("From the term")}</PageSectionTitle>
        <ListGroup>
          <Row end="90%" icon={ScanLineIcon}>
            {t("Ratios test")}
          </Row>
          <Row
            end={t({
              description: "How many pieces of homework were handed in, of all given.",
              message: "{done} of {all}",
              values: { all: "8", done: "7" },
            })}
            icon={ClipboardListIcon}
          >
            {t("Homework")}
          </Row>
          <Row icon={CheckIcon}>{t("“Per” and “percent”, sorted out")}</Row>
        </ListGroup>
      </PageSection>
    </SchoolPage>
  );
}
