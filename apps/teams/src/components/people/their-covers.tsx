"use client";

import { useDayWords } from "@/components/given/day";
import { getShownPath } from "@/lib/lead-paths";
import { CourseCover, CourseShelf } from "@zoonk/learn/_components/course-cover";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { Disclosure } from "@zoonk/ui/components/disclosure";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type SeenPerson, type Work, canChange, listDone, listToDo } from "./their-work";
import { WorkSheet } from "./their-work-sheet";
import { CoverFace, WorkCover } from "./work-cover";

/** Past this many, what they finished folds behind one line. */
const MOST_DONE = 8;

function DoneCovers({
  color,
  today,
  works,
}: {
  color: string | null;
  today: Date;
  works: readonly Work[];
}) {
  const t = useExtracted();
  const words = useDayWords(today);

  return works.map((work) => (
    <WorkCover color={color} key={work.id} work={work}>
      <span className="flex items-center gap-1.5 font-mono">
        <DoneMark />
        <span className="sr-only">
          {t({
            description: "[completion-status] Somebody did this.",
            id: "studyItemDone",
            message: "Done",
          })}
        </span>
        {work.doneOn && words(work.doneOn)}
      </span>
    </WorkCover>
  ));
}

/** What passed its day is for today: nothing here says somebody is late. */
function useDueWords(today: Date) {
  const words = useDayWords(today);
  return (day: Date) => words(day < today ? today : day);
}

/** What they picked to show whoever leads them, gone once its days are over. */
function Shown({
  company,
  person: { name, shown },
}: {
  company: string;
  person: Pick<SeenPerson, "name" | "shown">;
}) {
  const t = useExtracted();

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
          {shown.map(({ id, person, title }) => (
            <CourseCover
              art={person && <CoverFace person={person} />}
              ground="conversation"
              key={id}
              open={{ href: getShownPath({ company, from: "person", shownId: id }) }}
              picture={getSticker("speech bubble")}
              title={title ?? t({ description: "A practice with no name.", message: "A practice" })}
            />
          ))}
        </CourseShelf>
      </PageSection>
    )
  );
}

/** Only what was given and when it was done, never how it went. */
export function TheirCovers({
  color,
  company,
  person,
  runs,
}: {
  color: string | null;
  company: string;
  person: SeenPerson;
  runs: boolean;
}) {
  const t = useExtracted();
  const { firstDay, name, today, waits, works } = person;
  const [openId, setOpenId] = useState<string | null>(null);
  const dueWords = useDueWords(today);
  const toDo = listToDo(works);
  const done = listDone(works);
  // Taken back, it's gone from their works, and its sheet with it.
  const open = toDo.find(({ id }) => id === openId);
  const folds = done.length > MOST_DONE;

  return (
    <>
      <Shown company={company} person={person} />
      {waits.length + works.length > 0 ? (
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
      ) : (
        <p className="text-muted-foreground text-sm">{t("Nothing yet")}</p>
      )}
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
