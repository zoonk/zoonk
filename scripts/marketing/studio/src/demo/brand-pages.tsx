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
import { CourseCard } from "@zoonk/learner-web/company/course-card";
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
import { STAND_INS, type StandIn } from "../../../../../apps/brands/src/lib/stand-ins";
import { FinderField, SiteFrame, StepFrame } from "./brand-frame";

type Course = { lessonCount: number; picture: string; title: string };

function toCard({ lessonCount, picture, title }: Course) {
  return { imageUrl: `/marketing/brand-courses/${picture}.webp`, lessonCount, title };
}

/** A company's academy as it opens on a phone, down to where the screen ends. */
function AcademyPage({
  company,
  courses,
  line,
  photo,
  typed,
}: {
  company: StandIn;
  /** The ones it opens on, or the ones about what's `typed`. */
  courses: readonly Course[];
  /** What the company offers. */
  line: string;
  photo?: string;
  typed?: string;
}) {
  const { color } = STAND_INS[company];

  return (
    <SiteFrame company={company}>
      <main className="flex flex-1 flex-col gap-6 px-4 pt-5">
        <h1 className="text-xl leading-7 font-semibold tracking-tight text-balance">{line}</h1>
        <FinderField photo={photo} typed={typed} />
        <div className="grid gap-5">
          {courses.map((course) => (
            <CourseCard color={color} course={toCard(course)} href="/" key={course.picture} />
          ))}
        </div>
      </main>
    </SiteFrame>
  );
}

export function RoasteryPage() {
  const t = useExtracted("brandDemo");

  return (
    <AcademyPage
      company="roastery"
      courses={[
        { lessonCount: 5, picture: "iced-coffee", title: t("Iced coffee that isn’t watery") },
        { lessonCount: 6, picture: "sour-coffee", title: t("Why today’s cup tastes sour") },
        { lessonCount: 4, picture: "coffee-bag", title: t("Make a bag taste good to the end") },
      ]}
      line={t("Fresh coffee, and how to brew it at home.")}
    />
  );
}

export function RobotsPage() {
  const t = useExtracted("brandDemo");

  return (
    <AcademyPage
      company="robots"
      courses={[
        { lessonCount: 5, picture: "night-shift", title: t("Keep a machine running all night") },
        { lessonCount: 6, picture: "robot-reach", title: t("The arm can’t reach the second box") },
        { lessonCount: 4, picture: "robot-grip", title: t("Pick up a part without marking it") },
      ]}
      line={t("Robot arms for small factories, and how to put them to work.")}
    />
  );
}

export function BookingPage() {
  const t = useExtracted("brandDemo");

  return (
    <AcademyPage
      company="booking"
      courses={[
        { lessonCount: 5, picture: "no-show", title: t("Clients who don’t show up") },
        {
          lessonCount: 6,
          picture: "two-cities",
          title: t("Get booked by clients in other cities"),
        },
        { lessonCount: 4, picture: "lunch", title: t("Stop working through lunch") },
      ]}
      line={t("A booking page for people who work by the hour.")}
    />
  );
}

/** A bike shop's academy, once someone typed their problem and added a photo of it. */
export function BikesPage() {
  const t = useExtracted("brandDemo");

  return (
    <AcademyPage
      company="bikes"
      courses={[
        { lessonCount: 4, picture: "bike-hill", title: t("Shift before the hill, not on it") },
      ]}
      line={t("Bikes for getting around town, and how to keep them rolling.")}
      photo={t({ description: "A photo's file name.", message: "my-chain.jpg" })}
      typed={t("stop my chain slipping on hills")}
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
