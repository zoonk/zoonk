"use client";

import { showComingDay } from "@/lib/school-clock";
import { getNewPlanPath, getPlanPath } from "@/lib/school-paths";
import { getSchoolSubject } from "@/lib/school-subject";
import { type ListedPlan, type PlanList } from "@zoonk/core/schools/teaching/get-plan-list";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { SubjectGlyph } from "@zoonk/learn/_components/subject-label";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";

function RowInside({
  day,
  end,
  isSuggested = false,
  note,
  showsClass,
  title,
  track,
}: {
  day: string;
  end?: React.ReactNode;
  isSuggested?: boolean;
  note?: string | null;
  showsClass: boolean;
  title: string;
  track: ListedPlan["track"];
}) {
  return (
    <>
      <ListRowLeading className={isSuggested ? "opacity-50" : undefined}>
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
          <span>{day}</span>
        </ListRowTrailing>
      </ListRowBody>
    </>
  );
}

/** What's planned, and what would come next where nothing is, which one tap plans. */
export function ComingRows({
  plans: { coming, suggested, today },
  showsClass,
}: {
  plans: Pick<PlanList, "coming" | "suggested" | "today">;
  showsClass: boolean;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <ListGroup as="ul">
      {coming.map(({ plan, title, track }) => (
        <li key={plan.id}>
          <ListRowLink href={getPlanPath(plan.id)}>
            <RowInside
              day={showComingDay({ day: plan.day, locale, today })}
              showsClass={showsClass}
              title={title}
              track={track}
            />
          </ListRowLink>
        </li>
      ))}
      {suggested.map(({ item, time, track }) => (
        <li key={`${track.classSubjectId}:${track.gradeKey}:${time.day}:${time.slot}`}>
          <ListRowLink
            href={getNewPlanPath({
              day: time.day,
              gradeKey: track.isOneOfSeveral ? track.gradeKey : null,
              itemId: item.id,
              slot: time.slot,
              subjectId: track.classSubjectId,
            })}
          >
            <RowInside
              day={showComingDay({ day: time.day, locale, today })}
              end={
                <span>
                  {t({
                    description: "What a class would do next, that nobody planned yet.",
                    message: "Suggested",
                  })}
                </span>
              }
              isSuggested
              showsClass={showsClass}
              title={item.title}
              track={track}
            />
          </ListRowLink>
        </li>
      ))}
    </ListGroup>
  );
}

/** The class diary: what was taught on each day, or that there was no class. */
export function DiaryRows({
  past,
  showsClass,
  today,
}: Pick<PlanList, "past" | "today"> & { showsClass: boolean }) {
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
            showsClass={showsClass}
            title={
              title ||
              t({ description: "A day a class met, with nothing else written.", message: "Class" })
            }
            track={track}
          />
        );

        return (
          <li key={plan.id}>
            {plan.itemIds.length > 0 ? (
              <ListRowLink href={getPlanPath(plan.id)}>{inside}</ListRowLink>
            ) : (
              <ListRow>{inside}</ListRow>
            )}
          </li>
        );
      })}
    </ListGroup>
  );
}
