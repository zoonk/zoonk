import {
  getClassAboutPath,
  getClassKeysPath,
  getClassStudentsPath,
  getClassSubjectsPath,
  getTimetablePath,
} from "@/lib/class-paths";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { useExtracted } from "next-intl";
import { Door, Doors } from "../look/doors";
import { StudentStack } from "../look/student-stack";
import { type ClassView } from "./class-setup-view";
import { nameTaught } from "./name-taught";

/** Everything a class is set up with, one door each. */
export function SetupDoors({
  schoolClass: { gradeKeys, grades, id, subjects },
  seesKeys,
  students,
}: {
  schoolClass: ClassView;
  seesKeys: boolean;
  students: SeenClass["students"];
}) {
  const t = useExtracted();

  const own = grades.filter(({ key }) => gradeKeys.includes(key)).map(({ name }) => name);

  return (
    <Doors>
      <Door
        {...(students.length > 0
          ? { art: <StudentStack students={students} /> }
          : { kind: "loginCard" as const })}
        open={{ href: getClassStudentsPath(id) }}
        title={t("Students")}
      >
        {t("{count, number}", { count: students.length })}
      </Door>
      <Door kind="library" open={{ href: getClassSubjectsPath(id) }} title={t("Subjects")}>
        {nameTaught(subjects.map(({ name }) => name)) ??
          t("{count, number}", { count: subjects.length })}
      </Door>
      {subjects.length > 0 && (
        <Door
          kind="hours"
          open={{ href: getTimetablePath(id) }}
          title={t({
            description: "[class-times] When a class has its lessons.",
            id: "classHours",
            message: "Hours",
          })}
        >
          {subjects.every(({ meets }) => meets.length === 0) &&
            t({ description: "A setting nobody filled in yet.", message: "Not set" })}
        </Door>
      )}
      {seesKeys && (
        <Door
          kind="loginCode"
          open={{ href: getClassKeysPath(id) }}
          title={t("How students log in")}
        />
      )}
      <Door
        kind="school"
        open={{ href: getClassAboutPath(id) }}
        title={t({
          description: "Opens a class's name, its grades and what its room has.",
          message: "Name and room",
        })}
      >
        {grades.length > 1 && own.join(", ")}
      </Door>
    </Doors>
  );
}
