import { type CurriculumTextUse } from "@zoonk/db";
import { type CurriculumFramework, type CurriculumItem } from "./curriculum";

const TEXT_USE = {
  "own-words": "ownWords",
  show: "show",
  "this-school": "thisSchool",
} as const satisfies Record<CurriculumFramework["textUse"], CurriculumTextUse>;

const toDate = (day: string | null) => (day ? new Date(day) : null);

export function toFrameworkRow({
  id,
  isExam = false,
  textUse,
  validFrom,
  validTo,
  ...framework
}: CurriculumFramework) {
  return {
    ...framework,
    isExam,
    publisherId: id,
    textUse: TEXT_USE[textUse],
    validFrom: toDate(validFrom),
    validTo: toDate(validTo),
  };
}

/** `ids` gives each of the publisher's ids its row. A name and a picture it had stay when its file has none. */
export function toItemRow({
  frameworkId,
  ids,
  item,
  saved,
}: {
  frameworkId: string;
  ids: ReadonlyMap<string, string>;
  item: CurriculumItem;
  saved?: { picture: string | null; shortTitle: string | null };
}) {
  return {
    code: item.code,
    covers: item.covers ?? [],
    frameworkId,
    gradeKeys: item.grades,
    isTeachable: item.teachable,
    isWriting: item.isWriting ?? false,
    kind: item.kind,
    otherCodes: item.otherCodes,
    parentId: (item.parent && ids.get(item.parent)) || null,
    picture: item.picture ?? saved?.picture ?? null,
    position: item.order,
    publisherId: item.id,
    replacedBy: item.replacedBy,
    shortTitle: item.shortTitle ?? saved?.shortTitle ?? null,
    subjectKeys: item.subjects,
    text: item.text,
  };
}
