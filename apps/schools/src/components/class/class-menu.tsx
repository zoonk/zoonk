"use client";

import { getClassKeysPath, getClassSetupPath, getClassSubjectsPath } from "@/lib/class-paths";
import { exportStudentsAction } from "@/lib/export-actions";
import { getNewMessagePath } from "@/lib/family-paths";
import { getAskPath, getAttendancePath, getGivePath, getPapersPath } from "@/lib/school-paths";
import { toCsv } from "@/lib/to-csv";
import { useChange } from "@/lib/use-change";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { LearnLink } from "@zoonk/learn/learn-link";
import { DropdownMenuItem, DropdownMenuSeparator } from "@zoonk/ui/components/dropdown-menu";
import { downloadFile } from "@zoonk/utils/download";
import {
  BackpackIcon,
  CalendarDaysIcon,
  DownloadIcon,
  KeyRoundIcon,
  type LucideIcon,
  MegaphoneIcon,
  MessageCircleIcon,
  PrinterIcon,
  SlidersHorizontalIcon,
  UsersRoundIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";

/** The file's own columns, the same in every language, for whoever reads it with a program. */
const COLUMNS = [
  "number",
  "family_name",
  "given_name",
  "called_name",
  "birth_date",
  "grade",
  "official_numbers",
  "home_address",
  "family",
];

function MenuLink({
  children,
  href,
  icon: Icon,
}: {
  children: string;
  href: React.ComponentProps<typeof LearnLink>["href"];
  icon: LucideIcon;
}) {
  return (
    <DropdownMenuItem render={<LearnLink href={href} />}>
      <Icon aria-hidden="true" />
      {children}
    </DropdownMenuItem>
  );
}

/** The class's list as a spreadsheet. Taking it is in the history too. */
function DownloadItem({ id, name }: Pick<SeenClass, "id" | "name">) {
  const t = useExtracted();
  const { change, pending } = useChange();

  return (
    <DropdownMenuItem
      disabled={pending}
      onClick={() =>
        change(() => exportStudentsAction({ classId: id }), {
          onDone: ({ rows }) =>
            downloadFile(toCsv([COLUMNS, ...rows]), `${name}.csv`, "text/csv;charset=utf-8"),
        })
      }
    >
      <DownloadIcon aria-hidden="true" />
      {t({
        description: "[button] Saves a class's students as a spreadsheet.",
        message: "Download the list",
      })}
    </DropdownMenuItem>
  );
}

/** What its teacher has doors for, for a leader who doesn't teach it. */
function TeachItems({
  hasLessons,
  hasStudents,
  id,
  may,
}: Pick<SeenClass, "hasLessons" | "id" | "may"> & { hasStudents: boolean }) {
  const t = useExtracted();

  return (
    <>
      {may.giveWork && hasStudents && (
        <MenuLink href={getGivePath({ classId: id })} icon={BackpackIcon}>
          {hasLessons
            ? t({
                description: "[button] A teacher gives a class something to do.",
                message: "Give work",
              })
            : t("New test")}
        </MenuLink>
      )}
      {may.askRoom && (
        <MenuLink href={getAskPath({ classId: id })} icon={MegaphoneIcon}>
          {t({
            description: "On a button. A teacher asks questions to a whole class at once.",
            message: "Ask the class",
          })}
        </MenuLink>
      )}
    </>
  );
}

/** What's done less often with a class. */
export function ClassMenu({
  mayExport,
  seen: { hasLessons, id, may, name, students, taught },
}: {
  mayExport: boolean;
  seen: Pick<SeenClass, "hasLessons" | "id" | "may" | "name" | "students" | "taught">;
}) {
  const t = useExtracted();
  const teaches = taught.some(({ isMine }) => isMine);
  const hasColleagues = taught.some(({ isMine, teachers }) => !isMine && teachers !== null);
  const canDownload = mayExport && students.length > 0;
  const printsFromHere = teaches && may.seePapers && students.length > 0;
  const seesTeachers = !may.changeClass && hasColleagues;

  const hasAny =
    may.changeClass ||
    may.seeAttendance ||
    may.seeKeys ||
    may.writeFamilies ||
    canDownload ||
    printsFromHere ||
    seesTeachers;

  return (
    hasAny && (
      <TaskHeaderMenu>
        {may.seeAttendance && (
          <MenuLink href={getAttendancePath(id, "class")} icon={CalendarDaysIcon}>
            {t({
              description: "[button] Opens a class's attendance, to go to a day before today.",
              message: "Attendance on another day",
            })}
          </MenuLink>
        )}
        {!teaches && (
          <TeachItems hasLessons={hasLessons} hasStudents={students.length > 0} id={id} may={may} />
        )}
        {may.writeFamilies && (
          <MenuLink href={getNewMessagePath({ classId: id })} icon={MessageCircleIcon}>
            {t("Write to the families")}
          </MenuLink>
        )}
        {printsFromHere && (
          <MenuLink href={getPapersPath(id)} icon={PrinterIcon}>
            {t({
              description: "[button] Opens what there is to print about a class.",
              message: "Print papers",
            })}
          </MenuLink>
        )}
        {may.seeKeys && (
          <MenuLink href={getClassKeysPath(id)} icon={KeyRoundIcon}>
            {t("How students log in")}
          </MenuLink>
        )}
        {seesTeachers && (
          <MenuLink href={getClassSubjectsPath(id)} icon={UsersRoundIcon}>
            {t({
              description: "[button] Opens who teaches each subject of a class.",
              message: "Its teachers",
            })}
          </MenuLink>
        )}
        {canDownload && <DownloadItem id={id} name={name} />}
        {may.changeClass && (
          <>
            <DropdownMenuSeparator />
            <MenuLink href={getClassSetupPath(id)} icon={SlidersHorizontalIcon}>
              {t({
                description: "Opens what a class is set up with.",
                message: "Change the class",
              })}
            </MenuLink>
          </>
        )}
      </TaskHeaderMenu>
    )
  );
}
