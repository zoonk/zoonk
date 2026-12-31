"use client";

import { getAskPath } from "@/lib/school-paths";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type RoomToAsk } from "@zoonk/core/schools/room/get-room";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { SubjectPicture } from "../look/picture";
import { SubjectRow } from "../look/subject-row";

const PICTURE_SIZE = 32;

/** The class's subjects that have something to ask, one of which this is about. */
export function AskSubjects({ isKept, room }: { isKept: boolean; room: RoomToAsk }) {
  const t = useExtracted();
  const language = useAppLocale();
  const { classId, classSubjectId, languages, set, subjects } = room;

  // A test is asked as it was given, in the subject it was given in.
  if (isKept || set?.testId || subjects.length < 2) {
    return null;
  }

  return (
    <SubjectRow
      current={classSubjectId}
      label={t("Subjects")}
      subjects={subjects.map(({ id, key, name }) => ({
        href: getAskPath({ classId, subjectId: id }),
        id,
        name: readName({ language, languages, name }),
        picture: (
          <SubjectPicture
            className="size-full"
            languages={languages}
            size={PICTURE_SIZE}
            subjectKey={key}
          />
        ),
      }))}
    />
  );
}
