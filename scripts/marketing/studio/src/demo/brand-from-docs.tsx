"use client";

import {
  ListGroup,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle, PageTitle } from "@zoonk/learn/_components/page";
import { Spinner } from "@zoonk/ui/components/spinner";
import { CircleDashedIcon, GlobeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { DashboardFrame } from "./brand-frame";
import { CompanyLessonPlayer } from "./company-lesson-player";
import { useDepositLesson } from "./company-lessons";

type State = "ready" | "waiting" | "writing";

function Mark({ state }: { state: State }) {
  return (
    <span className="flex size-4 items-center justify-center">
      {state === "ready" && <span className="bg-foreground size-2.5 rounded-full" />}
      {state === "writing" && <Spinner aria-hidden="true" />}
      {state === "waiting" && (
        <CircleDashedIcon aria-hidden="true" className="text-muted-foreground size-4" />
      )}
    </span>
  );
}

/** A course whose lessons came from the company's own help pages, while they're being written. */
export function CourseFromDocs() {
  const t = useExtracted("brandDemo");

  const chapters: { lessons: { name: string; state: State }[]; title: string }[] = [
    {
      lessons: [
        { name: t("Say when you’re free"), state: "ready" },
        { name: t("Block a day off"), state: "ready" },
      ],
      title: t("Set your hours"),
    },
    {
      lessons: [
        { name: t("Remind everyone the day before"), state: "ready" },
        { name: t("Ask for a deposit"), state: "writing" },
      ],
      title: t("Stop the no-shows"),
    },
    {
      lessons: [
        { name: t("Put it on your website"), state: "waiting" },
        { name: t("Share one link everywhere"), state: "waiting" },
      ],
      title: t("Fill your week"),
    },
  ];

  return (
    <DashboardFrame current="courses">
      <div className="flex flex-col gap-3">
        <PageTitle>{t("Run a full calendar")}</PageTitle>
        <span className="text-muted-foreground flex items-center gap-2 text-sm">
          <GlobeIcon aria-hidden="true" className="size-4" />
          {t({
            description: "The address of a made-up company's help pages.",
            message: "yourapp.com/help",
          })}
        </span>
      </div>
      {chapters.map(({ lessons, title }) => (
        <PageSection key={title}>
          <PageSectionTitle>{title}</PageSectionTitle>
          <ListGroup>
            {lessons.map(({ name, state }) => (
              <ListRowLink href="#" key={name}>
                <ListRowLeading>
                  <Mark state={state} />
                </ListRowLeading>
                <ListRowContent>
                  <ListRowTitle>{name}</ListRowTitle>
                </ListRowContent>
              </ListRowLink>
            ))}
          </ListGroup>
        </PageSection>
      ))}
    </DashboardFrame>
  );
}

/** A step of it, drawn from the help page's words, which had no picture. */
export function StepFromDocs() {
  return <CompanyLessonPlayer at={1} company="booking" story={useDepositLesson()} />;
}
