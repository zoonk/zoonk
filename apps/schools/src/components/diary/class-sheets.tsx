import { PaperPage } from "@/components/app/paper-page";
import { readClassView } from "@/components/classes/read-class-view";
import { getTimetablePath } from "@/lib/class-paths";
import { isByNumber } from "@/lib/is-by-number";
import { getPapersPath } from "@/lib/school-paths";
import { listTimetableDays, toTimetable } from "@zoonk/core/schools/classes/class-timetable";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { buttonVariants } from "@zoonk/ui/components/button";
import { formatTimeOfDay } from "@zoonk/utils/date-format";
import { getExtracted } from "next-intl/server";

const COLUMNS = 5;
const DAYS = Array.from({ length: COLUMNS }, (_, index) => index + 1);

async function Sheet({
  children,
  classId,
  title,
  room,
}: {
  children: React.ReactNode;
  classId: string;
  title: string;
  room: string;
}) {
  const t = await getExtracted();

  return (
    <PaperPage
      title={title}
      back={{ href: getPapersPath(classId), label: t("Papers") }}
      print={t({ description: "Prints what's on the page.", message: "Print" })}
    >
      <div className="w-full max-w-3xl overflow-x-auto bg-white p-4 text-black ring-1 ring-black/10 sm:p-8 print:max-w-none print:overflow-visible print:p-0 print:ring-0">
        <h2 className="mb-4 text-lg font-bold">
          {room}
          <span className="hidden print:inline">{["", title].join(" · ")}</span>
        </h2>
        {children}
      </div>
    </PaperPage>
  );
}

const tableClass =
  "w-full border-collapse text-start text-sm tabular-nums [&_td]:border [&_td]:border-black/50 [&_td]:p-1 [&_th]:border [&_th]:border-black/50 [&_th]:p-1 [&_th]:text-start [&_th]:font-medium [&_tr]:break-inside-avoid";

export async function AttendanceSheet({
  room,
}: {
  room: Pick<SeenClass, "id" | "name" | "schoolId" | "students">;
}) {
  // Where a class is listed by name, its numbers are only for logging in and would be out of order here.
  const [t, isNumbered] = await Promise.all([getExtracted(), isByNumber(room.schoolId)]);

  return (
    <Sheet room={room.name} classId={room.id} title={t("Attendance sheet")}>
      <table className={tableClass}>
        <thead>
          <tr>
            <th scope="col">{t("Students")}</th>
            {DAYS.map((day) => (
              <th className="h-10 w-1/10" key={day} scope="col">
                <span className="sr-only">{t("Day {day, number}", { day })}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {room.students.map(({ name, number, enrollmentId }) => (
            <tr key={enrollmentId}>
              <th scope="row">
                {isNumbered && number !== null && <span className="me-2">{number}</span>}
                {name.full}
              </th>
              {DAYS.map((day) => (
                <td key={day} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Sheet>
  );
}

export async function TimetableSheet({ classId }: { classId: string }) {
  const [{ cycle, subjects, name, week: weekDays }, language, t] = await Promise.all([
    readClassView(classId),
    getAppLocale(),
    getExtracted(),
  ]);

  const rows = toTimetable(subjects);
  const title = t("Timetable");

  if (rows.length === 0) {
    return (
      <PlaceChildPage
        back={{ href: getPapersPath(classId), label: t("Papers") }}
        title={title}
        subtitle={name}
      >
        <LearnLink
          className={buttonVariants({ variant: "outline" })}
          href={getTimetablePath(classId)}
        >
          {t("Set class times")}
        </LearnLink>
      </PlaceChildPage>
    );
  }

  const weeks = Array.from({ length: cycle.by === "week" ? cycle.weeks : 1 }, (_, i) => i + 1);
  const clock = (time: string) => formatTimeOfDay({ locale: language, time });

  return (
    <Sheet room={name} classId={classId} title={title}>
      {weeks.map((week) => {
        const days = listTimetableDays({ cycle, language, rows, week, weekDays });

        return (
          <table key={week} className={tableClass}>
            {weeks.length > 1 && (
              <caption className="pt-5 pb-2 text-start font-semibold">
                {t("Week {number, number}", { number: week })}
              </caption>
            )}
            <thead>
              <tr>
                <th scope="col">{t("Time")}</th>
                {days.map(({ day, name: label }) => (
                  <th scope="col" key={day}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows
                .filter((row) => days.some(({ day }) => row.subjects[day]))
                .map((row) => (
                  <tr key={JSON.stringify(row)}>
                    <th scope="row">{[clock(row.starts), clock(row.ends)].join("–")}</th>
                    {days.map(({ day }) => (
                      <td key={day}>
                        {subjects.find((one) => one.id === row.subjects[day])?.name}
                      </td>
                    ))}
                  </tr>
                ))}
            </tbody>
          </table>
        );
      })}
    </Sheet>
  );
}
