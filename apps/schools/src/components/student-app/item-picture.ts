import { type DayItem } from "@zoonk/core/schools/student/day-contract";
import { type PictureKind, getKindPicture, getSubjectPicture } from "../look/kind-stickers";

const KINDS: Partial<Record<DayItem["kind"], PictureKind>> = {
  practice: "practice",
  quickCheck: "quickCheck",
  readAloud: "readAloud",
  test: "test",
  writing: "writing",
};

/** A language they learn is spoken, whatever its course is called. */
export function getOwnSubjectPicture({
  languages,
  subject: { key, language },
}: {
  languages: readonly string[];
  subject: Pick<DayItem["subject"], "key" | "language">;
}) {
  return language ? getKindPicture("talk") : getSubjectPicture({ languages, subjectKey: key });
}

/** Its own picture, or its kind's, or its subject's: the same one wherever it shows. */
export function getItemPicture({
  item: { kind, picture, subject },
  languages,
}: {
  item: Pick<DayItem, "kind" | "picture" | "subject">;
  languages: readonly string[];
}) {
  const own = KINDS[kind];

  return picture ?? (own ? getKindPicture(own) : getOwnSubjectPicture({ languages, subject }));
}
