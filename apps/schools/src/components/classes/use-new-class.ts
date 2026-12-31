import { guessGrade } from "@zoonk/core/schools/classes/guess-grade";
import { readStudentNames } from "@zoonk/core/schools/classes/read-student-names";
import { useState } from "react";
import { NOBODY, areGradesPicked } from "./names-field";

export type NewClassGrade = {
  key: string;
  name: string;
  /** Its name in every language its place writes, which is how a class's own says it. */
  names: Record<string, string>;
  short: string;
  subjects: string[];
};

export type NewClassSubject = { key: string; name: string };

export type NewClassAsked = {
  grades: NewClassGrade[];
  /** A teacher alone says what they teach. A school's class has every subject of its grade. */
  isAlone: boolean;
  subjects: NewClassSubject[];
  takesNames: boolean;
};

/** One question a page, in this order. Those with nothing to ask are left out. */
type Step = "grades" | "name" | "teaches" | "who";

/** What's been answered of a new class, and the question it's at. */
export function useNewClass({ grades, isAlone, subjects, takesNames }: NewClassAsked) {
  const [step, setStep] = useState<Step>("name");
  const [name, setName] = useState("");
  /** Null until somebody says so, and the class's own name does until then. */
  const [saidGrades, setSaidGrades] = useState<string[] | null>(null);
  const [students, setStudents] = useState(NOBODY);
  const [teaches, setTeaches] = useState<string[]>([]);

  const guess = guessGrade({
    grades: grades.map(({ key, names, short }) => ({ key, name: names, short })),
    name,
  });

  // A university has one, so there's nothing to pick.
  const only = grades.length === 1 ? grades[0] : undefined;
  const gradeKeys = saidGrades ?? [only?.key ?? guess].flatMap((key) => key ?? []);
  const own = grades.filter(({ key }) => gradeKeys.includes(key));
  const inGrades = new Set(own.flatMap((grade) => grade.subjects));
  const offered = subjects.filter(({ key }) => inGrades.has(key));
  const taught = teaches.filter((key) => inGrades.has(key));
  const people = readStudentNames(students.names);

  const asks: Record<Step, boolean> = {
    grades: takesNames && gradeKeys.length > 1 && people.length > 0,
    name: true,
    teaches: isAlone && offered.length > 0,
    who: takesNames,
  };

  const steps = (["name", "who", "grades", "teaches"] as const).filter((one) => asks[one]);
  const at = Math.max(0, steps.indexOf(step));

  const answered: Record<Step, boolean> = {
    grades: areGradesPicked(students, gradeKeys),
    name: name.trim() !== "" && gradeKeys.length > 0,
    teaches: taught.length > 0,
    who: people.length > 0,
  };

  return {
    called: name.trim(),
    goBack: at > 0 ? () => setStep(steps[at - 1] ?? "name") : null,
    /** Null on the last question. */
    goOn: at < steps.length - 1 ? () => setStep(steps[at + 1] ?? "name") : null,
    gradeKeys,
    isAnswered: answered[step],
    name,
    offered,
    own,
    people,
    setName,
    setSaidGrades,
    setStudents,
    setTeaches,
    /** With nobody in it yet, what comes next asks for no student's grade. */
    skipStudents: () => {
      setStudents(NOBODY);
      setStep(asks.teaches ? "teaches" : step);
    },
    step,
    students,
    taught,
  };
}
