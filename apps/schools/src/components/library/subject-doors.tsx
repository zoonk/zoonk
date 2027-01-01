import { getSubjectShelfPath } from "@/lib/library-paths";
import { type LibrarySubject } from "@zoonk/core/schools/library/get-subject-shelf";
import { readName } from "@zoonk/core/schools/places/read-name";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Door } from "../look/doors";
import { getSubjectPicture } from "../look/kind-stickers";

/** A door to each subject's year. They go inside `Doors`. */
export function SubjectDoors({
  languages,
  subjects,
}: {
  /** The school's. */
  languages: readonly string[];
  subjects: readonly LibrarySubject[];
}) {
  const language = useAppLocale();

  return subjects.map(({ key, name }) => (
    <Door
      key={key}
      open={{ href: getSubjectShelfPath({ subjectKey: key }) }}
      picture={getSubjectPicture({ languages, subjectKey: key })}
      title={readName({ language, languages: [...languages], name })}
    />
  ));
}
