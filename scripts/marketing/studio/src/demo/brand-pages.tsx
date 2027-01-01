"use client";

import { type CompanyCourse } from "@zoonk/core/brands/lessons/company-course";
import { getIconLine } from "@zoonk/core/brands/lessons/cover-icon";
import { type CoverIcon } from "@zoonk/core/brands/lessons/cover-icons";
import { type PictureArea } from "@zoonk/core/library/steps/contract/product-screen-schemas";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { CompanyLessons } from "@zoonk/learner-web/company/company-lessons";
import { CompanyPageMain, CompanyPageTitle } from "@zoonk/ui/patterns/company-page/company-page";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { SiteFrame, useCompanyName } from "./brand-frame";
import { type ProductPictureFile, photo } from "./product-drawing";
import { STAND_INS, type StandIn } from "./stand-ins";

type Lesson = { title: string } & (
  | { icon: CoverIcon }
  | { frame?: PictureArea; picture: ProductPictureFile }
);

const PRODUCT = { id: "product", name: "", slug: "product" };

function toCover(lesson: Lesson): CompanyCourse["cover"] {
  return "icon" in lesson
    ? { icon: getIconLine(lesson.icon), picture: null }
    : { icon: null, picture: { ...lesson.picture, frame: lesson.frame ?? null } };
}

function toCourse(lesson: Lesson, kind: CompanyCourse["kind"], language: string): CompanyCourse {
  const { title } = lesson;

  return {
    chapters: [{ id: title, lessons: [{ id: title, slug: title, title }], title }],
    cover: toCover(lesson),
    id: title,
    kind,
    language,
    line: null,
    minutes: 2,
    needs: null,
    opening: null,
    product: PRODUCT,
    slug: title,
    title,
    topicId: null,
  };
}

function LessonsPage({
  company,
  howTos,
  line,
  why,
}: {
  company: StandIn;
  howTos: readonly Lesson[];
  /** What the company offers. */
  line: string;
  why: Lesson;
}): ReactNode {
  const name = useCompanyName(company);
  const language = useAppLocale();

  return (
    <SiteFrame company={company}>
      <CompanyPageMain>
        <CompanyPageTitle>{line}</CompanyPageTitle>
        <CompanyLessons
          color={STAND_INS[company].color}
          company={{ name, slug: company }}
          courses={[]}
          home=""
          lessons={[
            toCourse(why, "why", language),
            ...howTos.map((lesson) => toCourse(lesson, "howTo", language)),
          ]}
          products={[]}
          topics={[]}
          website={null}
        />
      </CompanyPageMain>
    </SiteFrame>
  );
}

export function RoasteryPage() {
  const t = useExtracted("brandDemo");

  return (
    <LessonsPage
      company="roastery"
      howTos={[
        { picture: photo("iced-coffee"), title: t("Iced coffee that isn’t watery") },
        { picture: photo("coffee-bag"), title: t("Make a bag taste good to the end") },
      ]}
      line={t("Fresh coffee, and how to brew it at home.")}
      why={{ picture: photo("sour-coffee"), title: t("Why today’s cup tastes sour") }}
    />
  );
}

export function RobotsPage() {
  const t = useExtracted("brandDemo");

  return (
    <LessonsPage
      company="robots"
      howTos={[
        { icon: "robot", title: t("Teach the arm a new spot") },
        { picture: photo("robot-grip"), title: t("Pick up a part without marking it") },
      ]}
      line={t("Robot arms for small factories, and how to put them to work.")}
      why={{ picture: photo("robot-reach"), title: t("Keep a machine running all night") }}
    />
  );
}

export function BookingPage() {
  const t = useExtracted("brandDemo");

  return (
    <LessonsPage
      company="booking"
      howTos={[
        { icon: "bell", title: t("Remind everyone the day before") },
        { icon: "map", title: t("Get booked by clients in other cities") },
        { icon: "credit card", title: t("Ask for a deposit") },
      ]}
      line={t("A booking page for people who work by the hour.")}
      why={{ icon: "calendar", title: t("Clients who don’t show up") }}
    />
  );
}

const CHAIN = { height: 0.44, width: 0.44, x: 0.56, y: 0.46 };
const TEETH = { height: 0.44, width: 0.44, x: 0.26, y: 0.12 };

export function BikesPage() {
  const t = useExtracted("brandDemo");
  const gears = photo("bike-hill");

  return (
    <LessonsPage
      company="bikes"
      howTos={[
        { frame: CHAIN, picture: gears, title: t("Clean and oil your chain") },
        { frame: TEETH, picture: gears, title: t("See if your gears are worn") },
      ]}
      line={t("Bikes for getting around town, and how to keep them rolling.")}
      why={{ picture: gears, title: t("Shift before the hill, not on it") }}
    />
  );
}
