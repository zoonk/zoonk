import { getClassStudentsPath } from "@/lib/class-paths";
import {
  getAskPath,
  getClassPlanPath,
  getClassStagesPath,
  getClassWorkPath,
  getGivePath,
  getGradesPath,
  getPapersPath,
} from "@/lib/school-paths";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { FaceStack } from "@zoonk/learn/_components/person-face";
import { useExtracted } from "next-intl";
import { Door, Doors } from "../look/doors";

const MOST_FACES = 3;
const FACE_SIZE = "44cqw";

/** Everything somebody does with a class, each its own page, always in this order and only what's theirs. */
export function ClassDoors({
  isLearningToWrite,
  marks,
  seen: { hasLessons, id: classId, may, students, subjects, taught },
  stuck,
  subjectId,
  toCheck,
}: {
  isLearningToWrite: boolean;
  /** What the school calls them. Null where it gives none. */
  marks: string | null;
  seen: Pick<SeenClass, "hasLessons" | "id" | "may" | "students" | "subjects" | "taught">;
  /** How many need a hand. */
  stuck: number;
  /** The one the page is about. */
  subjectId: string | undefined;
  toCheck: number;
}) {
  const t = useExtracted();
  const teaches = taught.some(({ isMine }) => isMine);
  const hasStudents = students.length > 0;
  const graded = subjects.filter(({ maySeeMarks }) => maySeeMarks);
  const gradesOf = graded.find(({ id }) => id === subjectId) ?? graded[0];

  return (
    <Doors>
      <Door
        art={
          <FaceStack
            isNamed
            most={MOST_FACES}
            people={students
              .slice(0, MOST_FACES)
              .map(({ name, personId }) => ({ id: personId, name: name.full }))}
            size={FACE_SIZE}
          />
        }
        count={{
          label: t({
            description: "Said by a screen reader: how many students are stuck on something.",
            message: "{count, plural, one {# needs a hand} other {# need a hand}}",
            values: { count: stuck },
          }),
          tone: "needed",
          value: stuck,
        }}
        open={{ href: getClassStudentsPath(classId) }}
        title={t("Students")}
      />
      {teaches && may.giveWork && hasStudents && (
        <Door
          kind={hasLessons ? "giveWork" : "test"}
          open={{ href: getGivePath({ classId, subjectId }) }}
          title={
            hasLessons
              ? t({
                  description: "[button] A teacher gives a class something to do.",
                  message: "Give work",
                })
              : t("New test")
          }
        />
      )}
      {may.seeWork && (
        <Door
          count={{
            label: t({
              description:
                "Said by a screen reader: how much of what students handed in waits for their teacher.",
              message: "{count, number} to check",
              values: { count: toCheck },
            }),
            value: toCheck,
          }}
          kind="theirWork"
          open={{ href: getClassWorkPath(classId) }}
          title={
            hasLessons
              ? t({
                  description: "[class-work] What a class was given to do.",
                  message: "Their work",
                })
              : t("Tests")
          }
        />
      )}
      {isLearningToWrite && (
        <Door
          kind="writing"
          open={{ href: getClassStagesPath(classId) }}
          title={t({
            description: "Opens how each child of a class writes, while they learn to.",
            message: "Writing",
          })}
        />
      )}
      {teaches && may.askRoom && (
        <Door
          kind="askClass"
          open={{ href: getAskPath({ classId, subjectId }) }}
          title={t({
            description: "[button] A teacher asks questions to a whole class at once.",
            message: "Ask the class",
          })}
        />
      )}
      {may.plan && (
        <Door
          kind="plan"
          open={{ href: getClassPlanPath(classId) }}
          title={t({
            description: "[noun] What a class is going to be taught.",
            id: "classPlan",
            message: "Plan",
          })}
        />
      )}
      {may.seeMarks && marks && (
        <Door
          kind="grades"
          open={{ href: getGradesPath({ classId, subjectId: gradesOf?.id }) }}
          title={marks}
        />
      )}
      {may.seePapers && hasStudents && (
        <Door
          kind="papers"
          open={{ href: getPapersPath(classId) }}
          title={t({ description: "What's printed about a class.", message: "Papers" })}
        />
      )}
    </Doors>
  );
}
