"use client";

import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageTitle } from "@zoonk/learn/_components/page";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { BackLink } from "@zoonk/ui/components/page-top";
import { Spinner } from "@zoonk/ui/components/spinner";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { DashboardFrame } from "./brand-frame";
import { photo } from "./product-drawing";

/** What visitors sent the booking app, the ones no lesson answers yet in blue. */
export function QuestionsPage() {
  const t = useExtracted("brandDemo");

  const questions = [
    { asks: 38, lesson: null, words: t("Stop people booking at the last minute") },
    { asks: 31, lesson: t("Remind everyone the day before"), words: t("Send a reminder by text") },
    { asks: 22, lesson: t("Ask for a deposit"), words: t("Take payment before a call") },
    { asks: 17, lesson: null, words: t("Connect two calendars") },
    { asks: 9, lesson: null, words: t("Share meetings across a team") },
  ];

  const most = Math.max(...questions.map(({ asks }) => asks));

  return (
    <DashboardFrame current="questions">
      <PageTitle>{t("Questions")}</PageTitle>
      <ListGroup>
        {questions.map(({ asks, lesson, words }) => (
          <ListRowLink href="#" key={words}>
            <ListRowContent>
              <ListRowTitle>{words}</ListRowTitle>
              {lesson && (
                <ListRowDescription className="flex items-center gap-1.5">
                  <CheckIcon aria-hidden="true" className="text-success size-3.5 shrink-0" />
                  <span className="truncate">{lesson}</span>
                </ListRowDescription>
              )}
            </ListRowContent>
            <Meter as="span" className="h-2 w-20 shrink-0 self-center bg-transparent">
              <MeterFill
                as="span"
                className={lesson ? "bg-foreground/15" : "bg-success"}
                share={asks / most}
              />
            </Meter>
            <ListRowTrailing className="min-w-8 justify-end">{asks}</ListRowTrailing>
          </ListRowLink>
        ))}
      </ListGroup>
    </DashboardFrame>
  );
}

/** The roastery's video of an iced coffee, while its steps are found. */
export function FilmPage() {
  const t = useExtracted("brandDemo");

  return (
    <DashboardFrame company="roastery" current="lessons" isTask>
      <div className="flex flex-col items-start gap-5">
        <BackLink aria-label={t("New lesson")} href="#">
          {t("New lesson")}
        </BackLink>
        <PageTitle>
          {t({
            description: "Makes a lesson out of one video of somebody doing the task.",
            message: "Film it once",
          })}
        </PageTitle>
      </div>
      <div className="-mt-3 flex flex-col gap-5">
        {/* oxlint-disable-next-line next/no-img-element -- A photo served as its own file. */}
        <img
          alt=""
          className="aspect-3/2 w-full rounded-xl border object-cover"
          src={photo("iced-coffee").url}
        />
        <p className="flex items-center gap-2.5 text-base font-medium">
          <Spinner aria-hidden="true" />
          {t({
            description: "While AI watches a company's video to find the steps in it.",
            message: "Finding the steps",
          })}
        </p>
      </div>
    </DashboardFrame>
  );
}
