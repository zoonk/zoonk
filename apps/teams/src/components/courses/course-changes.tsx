"use client";

import { getDraftPath, getLessonEditPath } from "@/lib/training-paths";
import { type seeCourseChanges } from "@zoonk/core/teams/trainings/see-course-changes";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { StatusMark } from "@zoonk/learn/_components/status-mark";
import { Surface } from "@zoonk/learn/_components/surface";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { ChangedText } from "@zoonk/review/changed-text";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Label } from "@zoonk/ui/components/label";
import { Spinner } from "@zoonk/ui/components/spinner";
import { Textarea } from "@zoonk/ui/components/textarea";
import { BookOpenIcon, CircleAlertIcon, FileTextIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type z } from "zod";
import { ChangesBar } from "./changes-bar";
import { isOnItsWay } from "./is-on-its-way";
import { NotChecked } from "./not-checked";
import { CheckCourse } from "./try-again";
import { type WritingCost } from "./writing-price";

export type Changes = z.output<typeof seeCourseChanges.output>;
type OfTraining = { company: string; trainingId: string };

const MAX_NEWS = 400;

function WhatChanged({ changes }: Pick<Changes, "changes">) {
  const t = useExtracted();

  return (
    <ul className="flex flex-col gap-6">
      {changes.map(({ document, earlier, id, now, page }) => (
        <li className="flex flex-col gap-2" key={id}>
          <span className="text-muted-foreground flex items-center gap-2 text-sm">
            <FileTextIcon aria-hidden="true" className="size-4" />
            {[document, page !== null && t("page {page}", { page: String(page) })]
              .filter(Boolean)
              .join(", ")}
          </span>
          <Surface className="p-4 text-lg sm:p-5">
            {earlier === null ? now : <ChangedText after={now} before={earlier} />}
          </Surface>
        </li>
      ))}
    </ul>
  );
}

/** Everybody who takes the course keeps the lessons they have until a yes. */
function NewVersions({ company, trainingId, waiting }: OfTraining & Pick<Changes, "waiting">) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Title over lessons that were written again and wait for a yes.",
          message: "Written again",
        })}
      </PageSectionTitle>
      <ListGroup>
        {waiting.map(({ id, isRead, title, writing }) => (
          <ListRowLink href={getLessonEditPath({ company, lessonId: id, trainingId })} key={id}>
            <ListRowLeading>
              {isOnItsWay({ writing }) && <Spinner aria-label={t("Getting ready…")} />}
              {writing === "failed" && (
                <CircleAlertIcon
                  aria-label={t("Couldn’t be written")}
                  className="text-warning size-4"
                />
              )}
              {writing === "written" && (
                <StatusMark
                  label={
                    isRead
                      ? t({ description: "Somebody opened this lesson.", message: "Already read" })
                      : t("To read")
                  }
                  status={isRead ? "done" : "next"}
                />
              )}
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{title}</ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        ))}
      </ListGroup>
    </PageSection>
  );
}

function OldLessons({ changes, company, lessons, trainingId }: OfTraining & Changes) {
  const t = useExtracted();
  const ids = new Set(changes.flatMap(({ lessonId }) => lessonId ?? []));
  const old = lessons.filter(({ id }) => ids.has(id));

  return old.length > 0 ? (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Title over lessons that teach what a document said before it changed.",
          message:
            "{count, plural, one {# lesson says it the old way} other {# lessons say it the old way}}",
          values: { count: old.length },
        })}
      </PageSectionTitle>
      <ListGroup>
        {old.map(({ id, title }) => (
          <ListRowLink href={getLessonEditPath({ company, lessonId: id, trainingId })} key={id}>
            <ListRowIcon>
              <BookOpenIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{title}</ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        ))}
      </ListGroup>
    </PageSection>
  ) : null;
}

function toNews(changes: Changes["changes"]): string {
  return changes
    .flatMap(({ earlier, now }) => (earlier && now ? [now] : []))
    .join(" ")
    .slice(0, MAX_NEWS);
}

export function CourseChanges({
  company,
  cost,
  seen,
  trainingId,
}: OfTraining & { cost: WritingCost; seen: Changes }) {
  const t = useExtracted();
  const id = useId();
  const { changes, isGoing, isUnchecked, took, waiting } = seen;
  const [news, setNews] = useState(() => toNews(changes));
  const willTell = took !== null && took > 0;
  const back = getDraftPath({ company, trainingId });

  if (isUnchecked && !isGoing && waiting.length === 0) {
    return (
      <>
        <ListGroup>
          <NotChecked />
        </ListGroup>
        <BottomBar>
          <BottomBarActions>
            <CheckCourse company={company} trainingId={trainingId} />
          </BottomBarActions>
        </BottomBar>
      </>
    );
  }

  if (isGoing && waiting.length === 0) {
    return (
      <>
        <p className="flex items-center gap-3 font-medium" role="status">
          <Spinner aria-hidden="true" />
          {t("Reading what changed…")}
        </p>
        <RefreshUntilReady again={t("Check again")} />
      </>
    );
  }

  if (changes.length === 0 && waiting.length === 0) {
    return (
      <>
        <ListGroup>
          <ListRow>
            <ListRowLeading>
              <StatusMark status="done" />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{t("The course says what your documents say.")}</ListRowTitle>
            </ListRowContent>
          </ListRow>
        </ListGroup>
        <BottomBar>
          <BottomBarActions>
            <EnterLink href={back}>{t("Back to the course")}</EnterLink>
          </BottomBarActions>
        </BottomBar>
      </>
    );
  }

  return (
    <>
      <WhatChanged changes={changes} />
      {waiting.length > 0 ? (
        <NewVersions company={company} trainingId={trainingId} waiting={waiting} />
      ) : (
        <OldLessons {...seen} company={company} trainingId={trainingId} />
      )}
      {waiting.length > 0 && willTell && (
        <PageSection>
          <PageSectionTitle>
            <Label className="text-inherit" htmlFor={id}>
              {t({
                description:
                  "Over what people who already took a course are told about what changed in it.",
                message: "Whoever took it gets this, not the whole course",
              })}
            </Label>
          </PageSectionTitle>
          <Textarea
            id={id}
            maxLength={MAX_NEWS}
            onChange={(event) => setNews(event.target.value)}
            value={news}
          />
        </PageSection>
      )}
      {isGoing && <RefreshUntilReady again={t("Check again")} />}
      <ChangesBar company={company} cost={cost} news={news} seen={seen} trainingId={trainingId} />
    </>
  );
}
