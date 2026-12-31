import { getClassPlanPath } from "@/lib/library-paths";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type PlanList } from "@zoonk/core/schools/teaching/get-plan-list";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { SubjectPicture } from "../look/picture";
import { SubjectRow } from "../look/subject-row";
import { type PlanTrack, listPlanTracks } from "./pick-subject";

const PICTURE_SIZE = 32;
const toKey = ({ classSubjectId, gradeKey }: PlanTrack) => `${classSubjectId}:${gradeKey}`;

/** Which of the class's subjects the plan is about, where it has a few. */
export function PlanSubjects({
  classId,
  current,
  gradeNames,
  languages,
  plans,
}: {
  classId: string;
  current: PlanTrack;
  /** By grade key, for a class of several grades. */
  gradeNames: Record<string, string>;
  /** The school's. */
  languages: readonly string[];
  plans: Pick<PlanList, "uncharted" | "year">;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const tracks = listPlanTracks(plans);

  return (
    tracks.length > 1 && (
      <SubjectRow
        current={toKey(current)}
        label={t("Subjects")}
        subjects={tracks.map((track) => ({
          href: getClassPlanPath(classId, {
            gradeKey: track.isOneOfSeveral ? track.gradeKey : null,
            subjectId: track.classSubjectId,
          }),
          id: toKey(track),
          name: [
            readName({ language: locale, languages: [...languages], name: track.subjectName }),
            ...(track.isOneOfSeveral ? [gradeNames[track.gradeKey] ?? track.gradeKey] : []),
          ].join(", "),
          picture: (
            <SubjectPicture
              className="size-full"
              languages={languages}
              size={PICTURE_SIZE}
              subjectKey={track.subjectKey}
            />
          ),
        }))}
      />
    )
  );
}
