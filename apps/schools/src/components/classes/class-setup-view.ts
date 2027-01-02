import { type getClassSetup } from "@zoonk/core/schools/classes/get-classes";

type Answer = Awaited<ReturnType<typeof getClassSetup>>;
export type SavedSetup = Extract<Answer, { data: unknown }>["data"];
type SavedSubject = SavedSetup["subjects"][number];

export type Named = { key: string; name: string };
export type Person = { id: string; name: string };

export type SubjectView = Omit<SavedSubject, "others" | "teacher"> & {
  name: string;
  /** Everyone who teaches it, the one its sheet changes first. */
  taughtBy: string;
  teacher: Person | null;
};

export type ClassView = Pick<
  SavedSetup,
  | "cycle"
  | "gradeKeys"
  | "id"
  | "isAlone"
  | "name"
  | "namesSubjects"
  | "room"
  | "schoolId"
  | "shift"
  | "students"
  | "takesLanguages"
  | "takesNames"
> &
  Pick<SavedSetup, "bells" | "week"> & {
    canAdd: Named[];
    curricula: {
      counts: { grade: string; subject: string }[];
      name: string;
      publisherId: string;
    }[];
    grades: Named[];
    subjects: SubjectView[];
    taughtBy: string;
    teacher: Person | null;
  };
