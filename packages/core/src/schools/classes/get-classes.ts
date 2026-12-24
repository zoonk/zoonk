import "server-only";
import { getCourseTitles } from "../../courses/school-courses";
import { askSchool } from "../access/run-school-capability";
import {
  type ListedFramework,
  getSharedCurricula,
  listPlaceCurricula,
} from "../curricula/shared-curricula";
import { getSubjectCourse } from "./class-shape";
import { type ListedSubject, listClasses } from "./list-classes";
import { seeClassSetup } from "./see-class-setup";
import { seeNewClass } from "./see-new-class";
import { listTeachers } from "./teachers";

/** How many items a subject has in the grades of its class, from what each grade follows. */
function countItems({
  curricula,
  subject: { follows, key },
}: {
  curricula: readonly Pick<ListedFramework, "counts" | "publisherId">[];
  subject: Pick<ListedSubject, "follows" | "key">;
}): number {
  return follows.reduce((sum, { curriculum, grade }) => {
    const counts = curricula.find(({ publisherId }) => publisherId === curriculum)?.counts ?? [];
    return sum + (counts.find((one) => one.grade === grade && one.subject === key)?.items ?? 0);
  }, 0);
}

async function readTitles(subjectKeys: readonly string[]): Promise<Record<string, string>> {
  const ids = [...new Set(subjectKeys.flatMap((key) => getSubjectCourse(key) ?? []))].toSorted();
  return ids.length > 0 ? getCourseTitles(ids) : {};
}

/** A teacher's classes with how far each subject is through its year, or every class of the school. */
export async function getClasses({ schoolId }: { schoolId: string }) {
  "use cache: private";

  const answer = await askSchool(listClasses, { schoolId });

  if (answer.status !== "ready") {
    return answer;
  }

  const { classes, own, ...rest } = answer.data;
  const subjects = classes.flatMap((one) => one.subjects);
  const followed = subjects.filter(({ isMine }) => isMine).flatMap(({ follows }) => follows);

  const [shared, titles] = await Promise.all([
    getSharedCurricula([...new Set(followed.map(({ curriculum }) => curriculum))].toSorted()),
    readTitles(subjects.map(({ key }) => key)),
  ]);

  const curricula = [...shared, ...own];

  return {
    data: {
      ...rest,
      classes: classes.map((one) => ({
        ...one,
        subjects: one.subjects.map(({ follows, ...subject }) => ({
          ...subject,
          items: subject.isMine
            ? countItems({ curricula, subject: { follows, key: subject.key } })
            : 0,
        })),
      })),
      titles,
    },
    status: answer.status,
  };
}

/** One class's setup, with the names of what each subject follows and could follow. */
export async function getClassSetup({ classId }: { classId: string }) {
  "use cache: private";

  const answer = await askSchool(seeClassSetup, { classId });

  if (answer.status !== "ready") {
    return answer;
  }

  const { place, subjects, ...rest } = answer.data;
  const ofPlace = await listPlaceCurricula(place);
  const known = new Set(ofPlace.map(({ publisherId }) => publisherId));

  const chosen = subjects.flatMap(({ grades }) =>
    grades.flatMap(({ curriculum }) => curriculum ?? []),
  );

  const [others, titles] = await Promise.all([
    getSharedCurricula([...new Set(chosen)].filter((id) => !known.has(id)).toSorted()),
    readTitles(subjects.map(({ key }) => key)),
  ]);

  return {
    data: { ...rest, curricula: [...ofPlace, ...others], subjects, titles },
    status: answer.status,
  };
}

export async function getTeachers({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(listTeachers, { schoolId });
}

export async function getNewClass({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeNewClass, { schoolId });
}
