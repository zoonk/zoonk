import { getAddSubjectPath, getClassStudentsPath, getTimetablePath } from "@/lib/class-paths";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { useExtracted } from "next-intl";
import { ClassCircle } from "../look/class-circle";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";

export type MissingStep = "hours" | "students" | "subjects";

/** The next thing to say about a class that isn't set up yet, for whoever keeps it. */
export function SetupCover({
  classId,
  missing,
  name,
}: {
  classId: string;
  missing: MissingStep;
  name: string;
}) {
  const t = useExtracted();

  const steps = {
    hours: {
      action: t({
        description: "[button] Opens a class's timetable, to fill it in.",
        message: "Add its hours",
      }),
      art: { picture: getKindPicture("hours") },
      href: getTimetablePath(classId),
      title: t({
        description: "Asks for the days and times a class has lessons. {name} is the class.",
        message: "When does {name} meet?",
        values: { name },
      }),
    },
    students: {
      action: t("Add students"),
      art: { art: <ClassCircle className="size-24 sm:size-32" isNamed name={name} /> },
      href: getClassStudentsPath(classId),
      title: t({
        description: "Asks a teacher who the students of a class are. {name} is the class.",
        message: "Who’s in {name}?",
        values: { name },
      }),
    },
    subjects: {
      action: t("Add a subject"),
      art: { picture: getKindPicture("library") },
      href: getAddSubjectPath(classId),
      title: t({
        description: "Asks which subjects a class has. {name} is the class.",
        message: "What does {name} learn?",
        values: { name },
      }),
    },
  } as const;

  const { action, art, href, title } = steps[missing];

  return (
    <CoverShelf>
      <SchoolCover
        {...art}
        actions={
          <EnterLink href={href} size="lg">
            {action}
          </EnterLink>
        }
        title={title}
      />
    </CoverShelf>
  );
}
