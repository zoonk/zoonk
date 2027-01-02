"use client";

import { setClassHoursAction } from "@/lib/class-actions";
import { getClassSetupPath } from "@/lib/class-paths";
import { useAskBeforeLeaving } from "@/lib/use-ask-before-leaving";
import { useChange } from "@/lib/use-change";
import {
  type TimetableRow,
  getNextBell,
  isSameHours,
  joinTimetables,
  listTimetableDays,
  makeEmptyTimetable,
  toSubjectMeets,
  toTimetable,
} from "@zoonk/core/schools/classes/class-timetable";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { Toggle } from "@zoonk/ui/components/toggle";
import { CircleAlertIcon, ClipboardPasteIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type ClassView } from "./class-setup-view";
import { PasteTimetable } from "./paste-timetable";
import { TimetableTable } from "./timetable-table";

/** What was put in a class's table and isn't saved, for whoever leaves its page and comes back. */
const unsaved = new Map<string, TimetableRow[]>();

/** Which of the cycle's weeks the table shows. */
function Weeks({
  count,
  onPick,
  week,
}: {
  count: number;
  onPick: (week: number) => void;
  week: number;
}) {
  const t = useExtracted();

  return (
    <div className="flex gap-2">
      {Array.from({ length: count }, (_, index) => index + 1).map((one) => (
        <Toggle
          key={one}
          onPressedChange={() => onPick(one)}
          pressed={one === week}
          variant="outline"
        >
          {t({
            description: "One of the weeks a school's timetable takes turns in.",
            message: "Week {number, number}",
            values: { number: one },
          })}
        </Toggle>
      ))}
    </div>
  );
}

/** When a class has every subject, in one table: picked cell by cell, or pasted whole. */
export function Timetable({ schoolClass }: { schoolClass: ClassView }) {
  const t = useExtracted();
  const language = useAppLocale();
  const router = useRouter();
  const { bells, cycle, id: classId, name, subjects, week: weekDays } = schoolClass;
  const [week, setWeek] = useState(1);
  const [isPasting, setIsPasting] = useState(false);
  const [unread, setUnread] = useState<string[]>([]);
  /** Null until something is changed, so it's always what's saved until then. */
  const [edited, setEdited] = useState(() => unsaved.get(classId) ?? null);

  const { change, pending } = useChange(
    { changedMeanwhile: t("Someone else just changed these hours. The table shows theirs.") },
    {
      onRefused: {
        changedMeanwhile: () => {
          unsaved.delete(classId);
          setEdited(null);
          router.refresh();
        },
      },
    },
  );

  const saved = toTimetable(subjects);
  const rows = edited ?? (saved.length > 0 ? saved : makeEmptyTimetable(bells));

  const hours = toSubjectMeets({ rows, subjectIds: subjects.map(({ id }) => id) }).flatMap(
    ({ classSubjectId, meets }) => {
      const was = subjects.find(({ id }) => id === classSubjectId)?.meets ?? [];
      return isSameHours(meets, was) ? [] : [{ classSubjectId, meets, was }];
    },
  );

  const days = listTimetableDays({ cycle, language, rows, week, weekDays });
  const isEmpty = rows.every((row) => days.every(({ day }) => !row.subjects[day]));
  const hasWrongTime = rows.some(({ ends, starts }) => ends <= starts);

  useAskBeforeLeaving(() => hours.length > 0 && !pending);

  const put = (next: TimetableRow[]) => {
    unsaved.set(classId, next);
    setEdited(next);
  };

  const save = () =>
    change(() => setClassHoursAction({ classId, hours }), {
      onDone: () => {
        unsaved.delete(classId);
        router.push(getClassSetupPath(classId));
      },
    });

  return (
    <>
      <div className="flex flex-col gap-7">
        {isEmpty && isPasting && (
          <PasteTimetable
            dayNames={days.map((day) => day.name)}
            onRead={(read) => {
              setIsPasting(false);
              setUnread(read.unread);
              put(joinTimetables(rows, read.rows));
            }}
            rows={rows}
            schoolClass={schoolClass}
            week={week}
          />
        )}
        {unread.length > 0 && (
          <p className="flex items-center gap-1.5 text-sm" role="status">
            <CircleAlertIcon aria-hidden="true" className="text-warning size-4 shrink-0" />
            {t("We didn’t get “{words}”", { words: unread.join(", ") })}
          </p>
        )}
        {cycle.by === "week" && cycle.weeks > 1 && (
          <Weeks count={cycle.weeks} onPick={setWeek} week={week} />
        )}
        <div className="flex flex-col items-start gap-3">
          <TimetableTable days={days} label={name} onChange={put} rows={rows} subjects={subjects} />
          <div className="flex flex-wrap gap-2">
            <Button
              icon={<PlusIcon aria-hidden="true" />}
              onClick={() => put([...rows, { ...getNextBell(rows), subjects: {} }])}
              variant="outline"
            >
              {t({
                description: "[button] One more line in a class's timetable.",
                message: "Add a time",
              })}
            </Button>
            {isEmpty && !isPasting && (
              <Button
                className="max-sm:hidden"
                icon={<ClipboardPasteIcon aria-hidden="true" />}
                onClick={() => setIsPasting(true)}
                variant="outline"
              >
                {t("Paste it from your spreadsheet")}
              </Button>
            )}
          </div>
        </div>
      </div>
      <BottomBar>
        <BottomBarActions>
          <EnterButton busy={pending} disabled={hours.length === 0 || hasWrongTime} onClick={save}>
            {t("Save")}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
