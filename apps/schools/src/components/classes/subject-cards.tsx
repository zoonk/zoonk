"use client";

import { setClassTeacherAction } from "@/lib/class-actions";
import { getAddSubjectPath } from "@/lib/class-paths";
import { useChange } from "@/lib/use-change";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { readName } from "@zoonk/core/schools/places/read-name";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PictureCard, PictureCardAdd, PictureCards } from "@zoonk/learn/_components/picture-card";
import { SelectRow } from "@zoonk/learn/_components/select-row";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { CircleAlertIcon, UserIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { getSubjectPicture } from "../look/kind-stickers";
import { type ClassView, type Person, type SubjectView } from "./class-setup-view";
import { SubjectSheet } from "./subject-sheet";
import { useTeacherWhy } from "./use-teacher-why";

const NOBODY = "";

type Props = { schoolClass: ClassView; teachers: readonly Person[] };

/** Who has the whole class, from everyone who works at the school. */
export function ClassTeacher({ schoolClass: { id, taughtBy, teacher }, teachers }: Props) {
  const t = useExtracted();
  const why = useTeacherWhy();
  const { change, pending } = useChange();
  const none = t({ description: "A class that has no teacher for everything.", message: "Nobody" });

  return (
    <ListGroup className="max-w-column">
      <SelectRow
        icon={<UserIcon aria-hidden="true" />}
        label={t({
          description: "The teacher who has a class for everything.",
          message: "Class teacher",
        })}
        onChange={(value) =>
          change(
            () => setClassTeacherAction({ classId: id, personId: value === NOBODY ? null : value }),
            { why },
          )
        }
        pending={pending}
        shown={taughtBy || none}
        value={teacher?.id ?? NOBODY}
      >
        <option value={NOBODY}>{none}</option>
        {teachers.map(({ id: personId, name }) => (
          <option key={personId} value={personId}>
            {name}
          </option>
        ))}
      </SelectRow>
    </ListGroup>
  );
}

/** Who teaches it. In amber while nobody does, or while they have another class at that time. */
function SubjectLine({
  schoolClass: { isAlone, taughtBy: classTaughtBy, teacher: classTeacher },
  subject: { clash, taughtBy, teacher },
}: {
  schoolClass: ClassView;
  subject: SubjectView;
}) {
  const t = useExtracted();
  const shown = teacher ?? classTeacher;

  if (clash && shown) {
    return (
      <span className="text-warning-text font-medium">
        <CircleAlertIcon
          aria-hidden="true"
          className="me-1 inline-block size-3.5 align-[-0.125em]"
        />
        {t("{teacher} has {name} at that time too", { name: clash.className, teacher: shown.name })}
      </span>
    );
  }

  const who = taughtBy || classTaughtBy;

  if (who || isAlone) {
    return who;
  }

  return (
    <span className="text-warning-text font-medium">
      {t({ description: "A subject that has no teacher.", message: "No teacher yet" })}
    </span>
  );
}

/** What a class learns, for whoever keeps it. Each card opens what changes it. */
export function SubjectCards({ schoolClass, teachers }: Props) {
  const t = useExtracted();
  const [open, setOpen] = useState<string | null>(null);
  const subject = schoolClass.subjects.find(({ id }) => id === open);
  const canAdd = schoolClass.namesSubjects || schoolClass.canAdd.length > 0;

  return (
    <>
      <PictureCards>
        {schoolClass.subjects.map((one) => (
          <PictureCard
            chevron={false}
            key={one.id}
            open={{ onClick: () => setOpen(one.id) }}
            picture={getSubjectPicture({ subjectKey: one.key })}
            title={one.name}
          >
            <SubjectLine schoolClass={schoolClass} subject={one} />
          </PictureCard>
        ))}
        {canAdd && (
          <PictureCardAdd open={{ href: getAddSubjectPath(schoolClass.id) }}>
            {t("Add a subject")}
          </PictureCardAdd>
        )}
      </PictureCards>
      {subject && (
        <SubjectSheet
          key={subject.id}
          onClose={() => setOpen(null)}
          schoolClass={schoolClass}
          subject={subject}
          teachers={teachers}
        />
      )}
    </>
  );
}

/** The same to read, for a colleague who came for who teaches what. */
export function TaughtCards({ languages, taught }: Pick<SeenClass, "languages" | "taught">) {
  const language = useAppLocale();

  return (
    <PictureCards>
      {taught.map(({ id, key, name, teachers }) => (
        <PictureCard
          key={id}
          picture={getSubjectPicture({ languages, subjectKey: key })}
          title={readName({ language, languages, name })}
        >
          {teachers}
        </PictureCard>
      ))}
    </PictureCards>
  );
}
