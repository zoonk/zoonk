import { guessGrade } from "@zoonk/core/schools/classes/guess-grade";
import { useState } from "react";

/** A new class's name and its grades, which are what the name says until somebody picks. */
export function useClassName(
  grades: readonly { key: string; names: Record<string, string>; short: string }[],
) {
  const [name, setName] = useState("");
  const [pickedKeys, setPickedKeys] = useState<string[] | null>(null);
  const called = name.trim();

  const guess = guessGrade({
    grades: grades.map(({ key, names, short }) => ({ key, name: names, short })),
    name,
  });

  // A university has one, so there's nothing to pick.
  const only = grades.length === 1 ? grades[0] : undefined;
  const gradeKeys = pickedKeys ?? [only?.key ?? guess].flatMap((key) => key ?? []);

  return {
    called,
    gradeKeys,
    isNamed: called !== "" && gradeKeys.length > 0,
    name,
    setGrades: setPickedKeys,
    setName,
  };
}
