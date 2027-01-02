"use client";

import { useDayWords, useDueWords } from "@/components/given/day";
import { getShownPath } from "@/lib/lead-paths";
import { type seeFirstMonth } from "@zoonk/core/teams/path/see-first-month";
import { CourseCover, CourseShelf } from "@zoonk/learn/_components/course-cover";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { Disclosure } from "@zoonk/ui/components/disclosure";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { type SeenPerson, type Work, canChange, listDone, listToDo } from "./their-work";
import { WorkSheet } from "./their-work-sheet";
import { CoverFace, WorkCover } from "./work-cover";

/** Past this many, what they finished folds even where nothing else is left. */
const MOST_DONE = 8;

/** The day they finished it, with the mark that says so. */
function DoneDay({ day, today }: { day: Date; today: Date }) {
  const t = useExtracted();
  const words = useDayWords(today);

  return (
    <span className="flex items-center gap-1.5 font-mono">
      <DoneMark />
      <span className="sr-only">
        {t({
          description: "[completion-status] Somebody did this.",
          id: "studyItemDone",
          message: "Done",
        })}
      </span>
      {words(day)}
    </span>
  );
}

function DoneCovers({
  color,
  today,
  works,
}: {
  color: string | null;
  today: Date;
  works: readonly Work[];
}) {
  return works.map((work) => (
    <WorkCover color={color} key={work.id} work={work}>
      {work.doneOn && <DoneDay day={work.doneOn} today={today} />}
    </WorkCover>
  ));
}

/** What they picked to show whoever leads them, gone once its days are over. */
function Shown({
  company,
  person: { name, shown, today, works },
}: {
  company: string;
  person: Pick<SeenPerson, "name" | "shown" | "today" | "works">;
}) {
  const t = useExtracted();

  const doneOn = (situationId: string | null) =>
    works.find((work) => work.situationId !== null && work.situationId === situationId)?.doneOn;

  return (
    shown.length > 0 && (
      <PageSection>
        <PageSectionTitle>
          {t({
            description:
              "Title over the practice somebody picked to show. {name} is their first name.",
            message: "What {name} picked for you",
            values: { name: getFirstName(name) },
          })}
        </PageSectionTitle>
        <CourseShelf>
          {shown.map(({ id, person, situationId, title }) => {
            const day = doneOn(situationId);

            return (
              <CourseCover
                art={person && <CoverFace person={person} />}
                ground="conversation"
                key={id}
                open={{ href: getShownPath({ company, from: "person", shownId: id }) }}
                picture={getSticker("speech bubble")}
                title={
                  title ?? t({ description: "A practice with no name.", message: "A practice" })
                }
              >
                {day && <DoneDay day={day} today={today} />}
              </CourseCover>
            );
          })}
        </CourseShelf>
      </PageSection>
    )
  );
}

/**
 * Only what was given and when it was done, never how it went. What their road has isn't here again, and what they
 * finished folds under what's left.
 */
export function TheirCovers({
  color,
  company,
  month,
  person,
  runs,
}: {
  color: string | null;
  company: string;
  /** The road over this, while they're in it. */
  month: z.output<typeof seeFirstMonth.output> | null;
  person: SeenPerson;
  runs: boolean;
}) {
  const t = useExtracted();
  const { firstDay, name, shown, today, waits } = person;
  const [openId, setOpenId] = useState<string | null>(null);
  const dueWords = useDueWords(today);
  const pickedIds = new Set(shown.flatMap(({ situationId }) => situationId ?? []));

  const works = person.works.filter(
    ({ doneOn, id, situationId }) =>
      !month?.items.some(({ workId }) => workId === id) &&
      !(doneOn && situationId && pickedIds.has(situationId)),
  );

  const toDo = listToDo(works);
  const done = listDone(works);
  const left = waits.length + toDo.length;
  // Taken back, it's gone from their works, and its sheet with it.
  const open = toDo.find(({ id }) => id === openId);
  const folds = done.length > MOST_DONE || (done.length > 0 && (left > 0 || month !== null));
  const isEmpty = month === null && shown.length + left + done.length === 0;

  return (
    <>
      <Shown company={company} person={person} />
      {(left > 0 || (done.length > 0 && !folds)) && (
        <CourseShelf>
          {waits.map((wait) => (
            <WorkCover color={color} key={wait.id} work={wait}>
              {firstDay && <span className="font-mono">{dueWords(firstDay)}</span>}
            </WorkCover>
          ))}
          {toDo.map((work) => (
            <WorkCover
              color={color}
              key={work.id}
              open={canChange(work, runs) ? { onClick: () => setOpenId(work.id) } : undefined}
              work={work}
            >
              {work.dueOn && <span className="font-mono">{dueWords(work.dueOn)}</span>}
            </WorkCover>
          ))}
          {!folds && <DoneCovers color={color} today={today} works={done} />}
        </CourseShelf>
      )}
      {isEmpty && <p className="text-muted-foreground text-sm">{t("Nothing yet")}</p>}
      {folds && (
        <Disclosure
          summary={t({
            description:
              "Under what a company still has to do for a training: opens the things that are done.",
            message: "{count, number} done",
            values: { count: done.length },
          })}
        >
          <CourseShelf>
            <DoneCovers color={color} today={today} works={done} />
          </CourseShelf>
        </Disclosure>
      )}
      {open && (
        <WorkSheet
          company={company}
          key={open.id}
          name={name}
          onClose={() => setOpenId(null)}
          today={today}
          work={open}
        />
      )}
    </>
  );
}
