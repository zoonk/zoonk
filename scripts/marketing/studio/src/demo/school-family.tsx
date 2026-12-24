"use client";

import { ListGroup } from "@zoonk/learn/_components/list-group";
import { Bubble, BubbleContent } from "@zoonk/ui/components/bubble";
import { Button } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import {
  BookOpenIcon,
  CalendarIcon,
  CheckIcon,
  FileTextIcon,
  ListChecksIcon,
  type LucideIcon,
  PenLineIcon,
  Volume2Icon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { Face } from "./brand-frame";
import {
  Crest,
  PageHead,
  Row,
  SCHOOLS,
  type SchoolId,
  SchoolPage,
  SchoolScreen,
  SchoolStep,
} from "./school-frame";

/** What a family opens from a message: the question, and answers to tap. */
export function AbsenceQuestion() {
  const t = useExtracted("schoolDemo");

  return (
    <SchoolStep
      title={t({
        description: "A message to a family. Ben is a student's name.",
        message: "Ben isn’t at school today. What happened?",
      })}
    >
      <div className="flex flex-col gap-2.5">
        {[t("Sick"), t("Coming later"), t("I didn’t know")].map((answer, index) => (
          <Button
            className={cn("w-full", index > 0 && "bg-background")}
            key={answer}
            size="lg"
            variant={index === 0 ? "default" : "outline"}
          >
            {answer}
          </Button>
        ))}
      </div>
      <Bubble variant="muted">
        <BubbleContent>
          {t({
            description:
              "The answer a family gets after saying their child is sick. Ben is a student's name and Grace Lin his teacher's.",
            message: "Thanks. Get well soon, Ben! Grace Lin knows.",
          })}
        </BubbleContent>
      </Bubble>
    </SchoolStep>
  );
}

type Thing = { end: string; icon: LucideIcon; name: string };

function Child({
  here,
  name,
  school,
  schoolClass,
  things,
}: {
  here: string;
  name: string;
  school: SchoolId;
  schoolClass: string;
  things: readonly Thing[];
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <Face className="size-11 text-sm" name={name} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-lg leading-6 font-semibold tracking-[-0.02em]">
            {name.split(" ")[0]}
          </span>
          <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
            <Crest className="size-4" school={school} />
            {schoolClass}
          </span>
        </span>
        <span className="flex items-center gap-1.5 text-sm font-medium tabular-nums">
          <CheckIcon aria-hidden="true" className="text-success size-4" />
          {here}
        </span>
      </div>
      <ListGroup>
        {things.map(({ end, icon, name: thing }) => (
          <Row end={end} icon={icon} key={thing}>
            {thing}
          </Row>
        ))}
      </ListGroup>
    </section>
  );
}

/** Two children in two schools, on one page. */
export function FamilyToday() {
  const t = useExtracted("schoolDemo");

  return (
    <SchoolPage current="today" person="Amir Khan" who="family" schools={["riverbend", "maple"]}>
      <PageHead>{t("Today")}</PageHead>
      <div className="ring-border -mt-2 flex flex-col gap-5 rounded-2xl p-5 ring-1 ring-inset">
        <span className="flex items-center gap-3.5">
          <PenLineIcon aria-hidden="true" className="size-5 shrink-0" />
          <span className="text-base font-medium">
            {t({
              description: "A school's question to a family. Sara is a student's name.",
              message: "Can Sara go to the museum on Friday?",
            })}
          </span>
        </span>
        <span className="flex gap-2">
          <Button className="flex-1" size="lg" variant="outline">
            {t("No")}
          </Button>
          <Button className="flex-1" size="lg">
            {t("Yes")}
          </Button>
        </span>
      </div>
      <Child
        here="9:06"
        name="Omar Khan"
        school="riverbend"
        schoolClass="6A"
        things={[
          { end: t("Thu"), icon: ListChecksIcon, name: t("Ratios test") },
          { end: t("Fri"), icon: BookOpenIcon, name: t("Ten questions on ratios") },
        ]}
      />
      <Child
        here="8:05"
        name="Sara Khan"
        school="maple"
        schoolClass="2B"
        things={[{ end: t("Fri"), icon: CalendarIcon, name: t("Museum, bring a hat") }]}
      />
    </SchoolPage>
  );
}

/** A family that reads Spanish gets it in Spanish, whatever language the page is read in. */
const REPORT = {
  listen: "Escuchar",
  official: "Boleta oficial",
  skills: [
    { say: "Lee muy bien", share: 0.9, subject: "Lenguajes" },
    { say: "Cuida las plantas del salón", share: 0.78, subject: "Naturaleza" },
    { say: "Le cuestan las fracciones", share: 0.42, subject: "Matemáticas" },
  ],
  title: "Cómo va Diego",
  tonight:
    "Esta noche, pídale que parta una tortilla en cuartos y luego en octavos. ¿Dos octavos son lo mismo que un cuarto?",
} as const;

/** A report in plain words, which can be heard. */
export function FamilyReport() {
  return (
    <SchoolScreen>
      <header className="flex h-14 shrink-0 items-center gap-2.5 px-4">
        <Crest school="acacias" />
        <span className="text-sm font-semibold">{SCHOOLS.acacias.name}</span>
      </header>
      <main className="flex flex-col gap-8 px-4 pt-4">
        <PageHead
          end={
            <Button aria-label={REPORT.listen} size="icon-bar" variant="outline">
              <Volume2Icon aria-hidden="true" />
            </Button>
          }
        >
          {REPORT.title}
        </PageHead>
        <div className="flex flex-col gap-7">
          {REPORT.skills.map(({ say, share, subject }) => (
            <span className="flex flex-col gap-2.5" key={say}>
              <span className="text-lg font-semibold tracking-[-0.02em]">{say}</span>
              <Meter className="h-2">
                <MeterFill className="bg-success" share={share} />
              </Meter>
              <span className="text-muted-foreground text-xs">{subject}</span>
            </span>
          ))}
        </div>
        <p className="bg-muted/60 rounded-2xl p-5 text-base leading-7">{REPORT.tonight}</p>
        <ListGroup>
          <Row icon={FileTextIcon}>{REPORT.official}</Row>
        </ListGroup>
      </main>
    </SchoolScreen>
  );
}

const PICKED_TIME = "4:20";

/** The teacher's free times, for the family to pick one. */
export function MeetingTimes() {
  const t = useExtracted("schoolDemo");

  const days = [
    { day: t("Tuesday"), times: ["8:00", "8:20", "4:40"] },
    { day: t("Wednesday"), times: ["4:00", PICKED_TIME, "4:40"] },
    { day: t("Thursday"), times: ["7:40", "8:00", "5:00"] },
  ];

  return (
    <SchoolStep
      action={t("Book it")}
      title={t({
        description:
          "Asks a family to pick a time to meet a teacher. Grace Lin is the teacher and Omar the student.",
        message: "When can you talk with Grace Lin about Omar?",
      })}
    >
      <div className="flex flex-col gap-7">
        {days.map(({ day, times }) => (
          <div className="flex flex-col gap-3" key={day}>
            <span className="text-sm font-medium">{day}</span>
            <span className="grid grid-cols-3 gap-2.5">
              {times.map((time) => (
                <span
                  className={cn(
                    "border-input flex h-13 items-center justify-center rounded-xl border text-base font-medium tabular-nums",
                    time === PICKED_TIME && "border-foreground bg-foreground text-background",
                  )}
                  key={time}
                >
                  {time}
                </span>
              ))}
            </span>
          </div>
        ))}
      </div>
    </SchoolStep>
  );
}
