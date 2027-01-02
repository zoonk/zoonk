"use client";

import { toBy } from "@/components/give/giving";
import { useDayWords } from "@/components/given/day";
import { DaySheet } from "@/components/given/day-sheet";
import { useGivenTitle } from "@/components/given/given-title";
import { useGivenRefusals } from "@/components/given/use-given-refusals";
import { useStop } from "@/components/given/use-stop";
import { useEvery } from "@/components/required/use-rule-words";
import { useChange } from "@/components/use-change";
import { changeDayAction } from "@/lib/actions/given-actions";
import { getTrainingPath } from "@/lib/lead-paths";
import { getPathPath } from "@/lib/month-paths";
import { type seeGroup } from "@zoonk/core/teams/giving/see-group";
import { CourseCover, CourseShelf } from "@zoonk/learn/_components/course-cover";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PeopleMeter } from "@zoonk/learn/_components/people-meter";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { GivenSheet } from "./given-sheet";
import { WorkCover } from "./work-cover";

export type SeenGroup = z.output<typeof seeGroup.output>;
type Given = SeenGroup["given"][number];

/** The day it's for, or how often it comes around, or how long somebody new has. */
function useWhen(today: Date): (given: Given) => string {
  const t = useExtracted();
  const words = useDayWords(today);
  const every = useEvery();

  const whenOf = ({ dueInDays, dueInMonths, dueOn, everyMonths }: Given): string => {
    if (dueOn && dueOn >= today) {
      return words(dueOn);
    }

    if (everyMonths) {
      return every(everyMonths);
    }

    if (dueInMonths !== null) {
      return t({
        description:
          "Under a course: so many months after somebody new starts there, it's to be done.",
        message: "Month {count, number}",
        values: { count: dueInMonths },
      });
    }

    return dueInDays === null
      ? ""
      : t({
          description:
            "Under a course: so many days after somebody new starts there, it's to be done.",
          message: "Day {count, number}",
          values: { count: dueInDays },
        });
  };

  return whenOf;
}

/** What can be changed about something the whole team was given. */
function TeamGivenSheet({
  company,
  given,
  onClose,
  today,
}: {
  company: string;
  given: Given;
  onClose: () => void;
  today: Date;
}) {
  const t = useExtracted();
  const title = useGivenTitle()(given);
  const refusals = useGivenRefusals();
  const { id: assignmentId, kind, trainingId, whoeverJoins } = given;
  const stop = useStop({ assignmentId, company, title });
  const { change, pending } = useChange();
  const [isDating, setIsDating] = useState(false);

  if (isDating) {
    return (
      <DaySheet
        busy={pending}
        day={given}
        note={t({
          description: "Under a new day for something a whole team or company was given.",
          message: "Everyone who still has it gets the new day.",
        })}
        onClose={onClose}
        onSave={(when) =>
          change(() => changeDayAction(company, { assignmentId, by: toBy(when) }), {
            onReady: onClose,
            refusals,
          })
        }
        title={title}
        today={today}
        withDaysIn={whoeverJoins}
      />
    );
  }

  return (
    <>
      <GivenSheet
        busy={stop.pending}
        href={trainingId ? getTrainingPath(company, trainingId) : undefined}
        onClose={onClose}
        onDay={kind === "language" ? undefined : () => setIsDating(true)}
        onTakeBack={stop.ask}
        title={title}
      />
      {stop.dialog}
    </>
  );
}

/** What everybody in a team has to do, and the first month whoever joins it gets. */
export function TeamGets({
  color,
  company,
  group: { given, paths, today },
  runs,
  writes,
}: {
  color: string | null;
  company: string;
  group: SeenGroup;
  runs: boolean;
  /** May open a first month to change it. */
  writes: boolean;
}) {
  const t = useExtracted();
  const whenOf = useWhen(today);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = given.find(({ id }) => id === openId);

  const toOpen = ({ forEveryone, id, trainingId }: Given) => {
    if (runs || !forEveryone) {
      return { onClick: () => setOpenId(id) };
    }

    return trainingId ? { href: getTrainingPath(company, trainingId) } : undefined;
  };

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Title over the courses each person of a team is given.",
          message: "Everyone here gets",
        })}
      </PageSectionTitle>
      {given.length + paths.length > 0 ? (
        <CourseShelf>
          {given.map((item) => (
            <WorkCover color={color} key={item.id} open={toOpen(item)} work={item}>
              <PeopleMeter
                done={item.people.done}
                total={item.people.all}
                underWay={item.people.underWay}
              />
              <span className="min-w-0 truncate font-mono first-letter:uppercase">
                {whenOf(item)}
              </span>
            </WorkCover>
          ))}
          {paths.map(({ id, title }) => (
            <CourseCover
              ground={{ company: color }}
              key={id}
              open={writes ? { href: getPathPath(company, id) } : undefined}
              picture={getSticker("id badge")}
              title={title}
            >
              {t({
                description:
                  "Under a first month on a team's page: who gets it, which is each person who comes into the team.",
                message: "Whoever joins",
              })}
            </CourseCover>
          ))}
        </CourseShelf>
      ) : (
        <p className="text-muted-foreground text-sm">{t("Nothing yet")}</p>
      )}
      {open && (
        <TeamGivenSheet
          company={company}
          given={open}
          key={open.id}
          onClose={() => setOpenId(null)}
          today={today}
        />
      )}
    </PageSection>
  );
}
