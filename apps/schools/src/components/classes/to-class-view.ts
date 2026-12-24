import "server-only";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type ClassView, type Named, type Person, type SavedSetup } from "./class-setup-view";
import { nameSubject } from "./to-class-groups";

type SavedPerson = { familyName: string | null; givenName: string; id: string };

export function toPerson({ familyName, givenName, id }: SavedPerson): Person {
  return { id, name: [givenName, familyName].filter(Boolean).join(" ") };
}

/** A class's setup in the reader's language, which is all the screen draws. */
export function toClassView({
  isAlone,
  language,
  seesKeys,
  setup,
}: {
  isAlone: boolean;
  language: string;
  seesKeys: boolean;
  setup: SavedSetup;
}): ClassView {
  const { canAdd, curricula, grades, languages, own, subjects, teacher, titles, year, ...rest } =
    setup;

  const read = ({ key, name }: { key: string; name: Record<string, string> }): Named => ({
    key,
    name: readName({ language, languages, name }),
  });

  return {
    ...rest,
    canAdd: canAdd.map((subject) => read(subject)),
    curricula: [...own, ...curricula].map(({ counts, name, publisherId }) => ({
      counts,
      name,
      publisherId,
    })),
    grades: grades.map((grade) => read(grade)),
    isAlone,
    seesKeys,
    subjects: subjects.map(({ teacher: theirs, ...subject }) => ({
      ...subject,
      name: nameSubject({ key: subject.key, language, languages, subjects: year.subjects, titles }),
      teacher: theirs && toPerson(theirs),
    })),
    teacher: teacher && toPerson(teacher),
  };
}
