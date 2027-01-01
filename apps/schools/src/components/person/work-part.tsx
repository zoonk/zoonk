import { type ReadPerson } from "@/lib/read-person";
import { getGivePath } from "@/lib/school-paths";
import { getClass, getStudentLearning } from "@zoonk/core/schools/day/get-day";
import { getStudentWork } from "@zoonk/core/schools/paths/get-paths";
import { getWritingRoad } from "@zoonk/core/schools/writing/get-writing";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { isUuid } from "@zoonk/utils/uuid";
import { getExtracted } from "next-intl/server";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { StudentPath } from "../paths/student-path";
import { StudentDone } from "../student/student-done";
import { StudentLearning } from "../student/student-learning";
import { StudentWriting } from "../student/student-writing";

/** With nothing yet, whoever may gives them something from here. */
async function NoWorkYet({ classId, personId }: { classId: string | undefined; personId: string }) {
  const t = await getExtracted();
  const schoolClass = classId ? await getClass({ classId }) : null;

  const mayGive =
    schoolClass?.status === "ready" && schoolClass.data.hasLessons && schoolClass.data.may.giveWork;

  return (
    <CoverShelf>
      <SchoolCover
        actions={
          classId &&
          mayGive && (
            <EnterLink href={getGivePath({ classId, personIds: [personId] })} size="lg">
              {t({
                description: "[button] A teacher gives a class something to do.",
                message: "Give work",
              })}
            </EnterLink>
          )
        }
        ground="unwritten"
        picture={getKindPicture("theirWork")}
        title={t({
          description: "A student hasn't answered anything yet, so nobody can say how they do.",
          message: "No work yet",
        })}
      />
    </CoverShelf>
  );
}

/** How a student does: the path they're on, what they know, how they write and what they did. */
export async function WorkPart({
  ask,
  read: { person },
}: {
  /** A skill somebody came to put on their path. */
  ask: string | undefined;
  read: ReadPerson;
}) {
  const { id: personId, student } = person;

  const [learning, work, road] = await Promise.all([
    getStudentLearning({ personId }),
    getStudentWork({ personId }),
    getWritingRoad({ personId }),
  ]);

  const skills = learning.status === "ready" ? learning.data : null;
  const hasSkills = skills !== null && skills.subjects.some((subject) => subject.skills.length > 0);
  const { classId, done, paths, today } = work.status === "ready" ? work.data : NOTHING;
  const hasRoad = road.status === "ready" && road.data !== null;

  if (!hasSkills && !hasRoad && done.length === 0 && paths.length === 0) {
    return <NoWorkYet classId={student.classes[0]?.id} personId={personId} />;
  }

  const wanted = isUuid(ask) ? ask : undefined;
  // With a path open in several subjects, the skill goes on the one of its own.
  const subjectOfWanted = skills?.subjects.find((one) =>
    one.skills.some(({ id }) => id === wanted),
  );

  return (
    <>
      {classId &&
        today &&
        paths.map((path) => (
          <StudentPath
            addSkillId={
              path.classSubjectId === subjectOfWanted?.classSubjectId ? wanted : undefined
            }
            key={path.id}
            path={path}
            student={{ classId, personId }}
            today={today}
          />
        ))}
      {skills && <StudentLearning learning={skills} personId={personId} />}
      <StudentWriting personId={personId} />
      {done.length > 0 && today && <StudentDone done={done} today={today} />}
    </>
  );
}

const NOTHING = { classId: null, done: [], paths: [], today: null };
