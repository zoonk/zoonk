"use client";

import { TextField } from "@/components/app/text-field";
import { addNamedSubjectAction, addSubjectAction } from "@/lib/class-actions";
import { getClassCoursesPath, getClassPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { Door, Doors } from "../look/doors";
import { getSubjectPicture } from "../look/kind-stickers";
import { type ClassView } from "./class-setup-view";

const MAX_SUBJECT = 80;

/** A university writes what each class studies, by the name it goes by there. */
function NameSubject({
  onAdded,
  schoolClass: { id },
}: {
  onAdded: (name: string) => void;
  schoolClass: ClassView;
}) {
  const t = useExtracted();
  const formId = useId();
  const { change, pending } = useChange();
  const [name, setName] = useState("");
  const isReady = name.trim() !== "";

  return (
    <>
      <form
        className="max-w-column"
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();

          if (isReady && !pending) {
            change(() => addNamedSubjectAction({ classId: id, name }), {
              onDone: () => onAdded(name.trim()),
            });
          }
        }}
      >
        <TextField
          autoComplete="off"
          autoFocus
          label={t({
            description: "[item-name] What a school, a class, a subject or a role is called.",
            id: "itemName",
            message: "Name",
          })}
          maxLength={MAX_SUBJECT}
          onChange={setName}
          required
          value={name}
        />
      </form>
      <BottomBar>
        <BottomBarActions>
          <EnterButton busy={pending} disabled={!isReady} form={formId} size="lg" type="submit">
            {t({ description: "On a button. Gives a class one more subject.", message: "Add" })}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}

/** One more subject of the school's, or one of our courses. A press adds it, and the class opens with it. */
export function AddSubject({
  coursesGrade,
  schoolClass,
}: {
  /** The grade whose courses it could have. Null for a class too young for one. */
  coursesGrade: string | null;
  schoolClass: ClassView;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { change } = useChange();
  const { canAdd, id, name: className, namesSubjects, takesLanguages } = schoolClass;

  const finish = (name: string) => {
    showSuccessToast(
      t({
        description: "[status] {className} is a class and {name} the subject it was just given.",
        message: "{className} has {name}",
        values: { className, name },
      }),
    );

    router.push(getClassPath(id));
  };

  const ofOurs = (
    <>
      {takesLanguages && (
        <Door
          kind="talk"
          open={{ href: `/classes/${id}/language` }}
          title={t({
            description: "A language for a class to learn, such as Spanish.",
            message: "A language",
          })}
        />
      )}
      {coursesGrade && (
        <Door
          kind="lesson"
          open={{ href: getClassCoursesPath(id, coursesGrade) }}
          title={t({
            description: "One of Zoonk's own courses, for a class.",
            message: "A course",
          })}
        />
      )}
    </>
  );

  if (namesSubjects) {
    return (
      <>
        <NameSubject onAdded={finish} schoolClass={schoolClass} />
        <Doors>{ofOurs}</Doors>
      </>
    );
  }

  return (
    <Doors>
      {canAdd.map(({ key, name }) => (
        <Door
          key={key}
          open={{
            onClick: () =>
              change(() => addSubjectAction({ classId: id, subjectKey: key }), {
                onDone: () => finish(name),
              }),
          }}
          picture={getSubjectPicture({ subjectKey: key })}
          title={name}
        />
      ))}
      {ofOurs}
    </Doors>
  );
}
