"use client";

import { showNearDay } from "@/lib/school-clock";
import { getNewPlanPath, getPlanPath } from "@/lib/school-paths";
import { getSchoolSubject } from "@/lib/school-subject";
import { type BoardPhotos } from "@zoonk/core/schools/day/board-photos";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type DiaryLine, type PlanList } from "@zoonk/core/schools/teaching/get-plan-list";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowChevronSpace,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { SubjectGlyph } from "@zoonk/learn/_components/subject-label";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { cn } from "@zoonk/ui/lib/utils";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { BoardSheet } from "../board-photos/board-sheet";
import { SchoolCrest } from "../class/school-crest";

type School = PlanList["schools"][number];

const ONE_SCHOOL: readonly School[] = [];

function RowInside({
  day,
  end,
  note,
  schools,
  showsClass,
  title,
  track,
}: {
  /** Null for what has no day yet. */
  day: string | null;
  end?: React.ReactNode;
  note?: string | null;
  /** Empty for whoever teaches at one school. */
  schools: readonly School[];
  showsClass: boolean;
  title: string;
  track: DiaryLine["track"];
}) {
  const school = schools.find(({ id }) => id === track.schoolId);

  return (
    <>
      <ListRowLeading>
        <SubjectGlyph subject={getSchoolSubject(track.subjectKey)} />
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className="line-clamp-2">
            <ItemLine text={title} />
          </ListRowTitle>
          {note && <ListRowDescription>{note}</ListRowDescription>}
        </ListRowContent>
        <ListRowTrailing className="font-sans">
          {end}
          {showsClass && <span>{track.className}</span>}
          {school && <SchoolCrest className="size-5" isNamed school={school} />}
          {day && <span className="inline-block first-letter:uppercase">{day}</span>}
        </ListRowTrailing>
      </ListRowBody>
    </>
  );
}

function PlanRow({ href, ...row }: { href: string } & React.ComponentProps<typeof RowInside>) {
  return (
    <li>
      <ListRowLink href={href}>
        <RowInside {...row} />
      </ListRowLink>
    </li>
  );
}

/** What's planned, and then what comes next where nothing is, which one tap opens. */
export function ComingPlans({
  plans: { coming, suggested, today },
  schools = ONE_SCHOOL,
  showsClass,
}: {
  plans: Pick<PlanList, "coming" | "suggested" | "today">;
  schools?: readonly School[];
  showsClass: boolean;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const tracks = [...coming, ...suggested].map(({ track }) => track);
  const isMixed = new Set(tracks.map(({ subjectKey }) => subjectKey)).size > 1;

  /** Beside each other, a color alone doesn't say which subject it is. */
  const nameSubject = ({ subjectName }: (typeof tracks)[number]) =>
    isMixed ? readName({ language: locale, languages: [], name: subjectName }) : null;

  return (
    <>
      {coming.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({ description: "Over the classes a teacher has planned.", message: "Planned" })}
          </PageSectionTitle>
          <ListGroup as="ul">
            {coming.map(({ plan, title, track }) => (
              <PlanRow
                day={showNearDay({ day: plan.day, locale, today })}
                href={getPlanPath(plan.id)}
                key={plan.id}
                note={nameSubject(track)}
                schools={schools}
                showsClass={showsClass}
                title={title}
                track={track}
              />
            ))}
          </ListGroup>
        </PageSection>
      )}
      {suggested.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Next lessons")}</PageSectionTitle>
          <ListGroup as="ul">
            {suggested.map(({ item, time, track }) => (
              <PlanRow
                day={time && showNearDay({ day: time.day, locale, today })}
                href={getNewPlanPath({
                  day: time?.day,
                  gradeKey: track.isOneOfSeveral ? track.gradeKey : null,
                  itemId: item.id,
                  slot: time?.slot,
                  subjectId: track.classSubjectId,
                })}
                key={`${track.classSubjectId}:${track.gradeKey}:${item.id}`}
                note={nameSubject(track)}
                schools={schools}
                showsClass={showsClass}
                title={item.title}
                track={track}
              />
            ))}
          </ListGroup>
        </PageSection>
      )}
    </>
  );
}

const NO_BOARDS: readonly BoardPhotos[] = [];

/** The class diary: what was taught on each day, or that there was no class. */
export function DiaryRows({
  boards = NO_BOARDS,
  past,
  schools = ONE_SCHOOL,
  showsClass,
  today,
}: Pick<PlanList, "today"> & {
  /** What was on the board, for whoever teaches the class or leads the school. */
  boards?: readonly BoardPhotos[];
  past: readonly DiaryLine[];
  schools?: readonly School[];
  showsClass: boolean;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <ListGroup as="ul">
      {past.map(({ plan, title, track }) => {
        const inside = (
          <RowInside
            day={formatIsoDate({ isoDate: plan.day, locale, today })}
            end={plan.state === "taught" && plan.taughtItemIds.length > 0 && <DoneMark />}
            note={plan.state === "skipped" ? t("No class that day") : null}
            schools={schools}
            showsClass={showsClass}
            title={
              title ||
              t({
                description: "A day a class met, with nothing else written.",
                message: "Class as usual",
              })
            }
            track={track}
          />
        );

        const row =
          plan.itemIds.length > 0 ? (
            <ListRowLink className="min-w-0 flex-1" href={getPlanPath(plan.id)}>
              {inside}
            </ListRowLink>
          ) : (
            <ListRow className="min-w-0 flex-1">
              {inside}
              <ListRowChevronSpace />
            </ListRow>
          );

        const board = boards.find(({ sessionId }) => sessionId === plan.id);

        return (
          <li className={cn(boards.length > 0 && "flex items-center gap-1")} key={plan.id}>
            {row}
            {board && <BoardSheet board={board} />}
            {!board && boards.length > 0 && (
              <span aria-hidden="true" className="size-7.5 shrink-0" />
            )}
          </li>
        );
      })}
    </ListGroup>
  );
}
