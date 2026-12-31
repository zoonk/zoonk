"use client";

import { createContext, use } from "react";
import { type SchoolBuddy } from "../buddy/school-buddy";

export type OwnStudent = {
  /** By their grade. Null for one in no class. */
  age: number | null;
  /** Null for one who hasn't picked theirs. */
  buddy: SchoolBuddy | null;
  name: string;
  personId: string;
};

const StudentContext = createContext<OwnStudent | null>(null);

export function OwnStudentProvider({
  children,
  student,
}: {
  children: React.ReactNode;
  student: OwnStudent | null;
}) {
  return <StudentContext value={student}>{children}</StudentContext>;
}

/** Whoever is doing the task around it. Null while somebody only looks at it. */
export function useOwnStudent(): OwnStudent | null {
  return use(StudentContext);
}
