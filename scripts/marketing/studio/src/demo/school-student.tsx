"use client";

import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SubjectLabel } from "@zoonk/learn/_components/subject-label";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import {
  AppleIcon,
  BikeIcon,
  CatIcon,
  FishIcon,
  FlowerIcon,
  GuitarIcon,
  IceCreamConeIcon,
  RocketIcon,
  UmbrellaIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { Face } from "./brand-frame";
import { PageHead, Row, SchoolPage, SchoolScreen, SchoolStep } from "./school-frame";

const ADULT = "Ines Duarte";
const CHILD = "Lia Rocha";

/** What a student opens on: the class's lesson, then what's due. */
export function StudentToday() {
  const t = useExtracted("schoolDemo");

  return (
    <SchoolPage current="today" person="Ava Brooks" who="student">
      <PageHead>{t("Today")}</PageHead>
      <div className="ring-border -mt-2 flex flex-col gap-6 rounded-2xl p-5 ring-1 ring-inset">
        <div className="flex flex-col gap-3">
          <SubjectLabel subject="math">{t("Math")}</SubjectLabel>
          <span className="text-2xl font-semibold tracking-[-0.03em]">
            {t("Paint that matches")}
          </span>
        </div>
        <Button size="lg">{t("Start")}</Button>
      </div>
      <PageSection>
        <PageSectionTitle>
          {t({ description: "A student's homework, over its list.", message: "Due" })}
        </PageSectionTitle>
        <ListGroup>
          <Row end={t("Fri")} subject="science">
            {t("A plant in the dark")}
          </Row>
          <Row end={t("Fri")} subject="math">
            {t("Ten questions on ratios")}
          </Row>
          <Row end={t("Mon")} subject="languages">
            {t("My street, in 150 words")}
          </Row>
        </ListGroup>
      </PageSection>
      <PageSection>
        <PageSectionTitle>{t("Tests")}</PageSectionTitle>
        <ListGroup>
          <Row end={t("Thu")} subject="math">
            {t({ description: "The name of a test, on ratios in math.", message: "Ratios" })}
          </Row>
        </ListGroup>
      </PageSection>
    </SchoolPage>
  );
}

/** Someone at school to talk to, from any page a student is on. */
export function NeedToTalk() {
  const t = useExtracted("schoolDemo");

  return (
    <SchoolStep
      action={t({
        description: "A student's button. Ines is the adult at school who will come to them.",
        message: "Ask Ines to find me",
      })}
      title={t("Need to talk?")}
    >
      <div className="bg-muted/60 flex flex-col items-center gap-4 rounded-3xl px-6 py-12 text-center">
        <Face className="bg-background size-24 text-3xl" name={ADULT} />
        <span className="flex flex-col gap-1">
          <span className="text-2xl font-semibold tracking-[-0.03em]">{ADULT}</span>
          <span className="text-muted-foreground text-base">
            {t("Room {number}", { number: "12" })}
          </span>
        </span>
      </div>
    </SchoolStep>
  );
}

const PICTURES = [
  { color: "text-[#e5484d]", icon: AppleIcon },
  { color: "text-[#1a7fd4]", icon: BikeIcon },
  { color: "text-[#c2620a]", icon: CatIcon },
  { color: "text-[#0d8f83]", icon: FishIcon },
  { color: "text-[#c2388f]", icon: FlowerIcon },
  { color: "text-[#8a5a20]", icon: GuitarIcon },
  { color: "text-[#7c4ddb]", icon: IceCreamConeIcon },
  { color: "text-[#3f5bd9]", icon: RocketIcon },
  { color: "text-[#2f8f3e]", icon: UmbrellaIcon },
];

const PICKED_PICTURES = 2;
const PASSWORD_PICTURES = [1, 2, 3];

/** How a child who can't read yet signs in: three pictures only they know. */
export function PicturePassword() {
  return (
    <SchoolScreen>
      <main className="flex flex-1 flex-col items-center px-4 pt-12">
        <Face className="size-20 text-2xl" name={CHILD} />
        <span className="mt-3 text-2xl font-semibold tracking-[-0.02em]">
          {CHILD.split(" ")[0]}
        </span>
        <span className="mt-5 flex gap-2.5">
          {PASSWORD_PICTURES.map((step) => (
            <span
              className={cn(
                "size-3 rounded-full",
                step <= PICKED_PICTURES ? "bg-foreground" : "bg-surface-3",
              )}
              key={step}
            />
          ))}
        </span>
        <div className="mt-8 grid w-full grid-cols-3 gap-3">
          {PICTURES.map(({ color, icon: Icon }) => (
            <span
              className="bg-muted/60 flex aspect-square items-center justify-center rounded-3xl"
              key={color}
            >
              <Icon aria-hidden="true" className={cn("size-14", color)} strokeWidth={1.75} />
            </span>
          ))}
        </div>
      </main>
    </SchoolScreen>
  );
}
