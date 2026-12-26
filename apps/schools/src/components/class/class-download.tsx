import { getMyAreas } from "@zoonk/core/schools/schools/my-schools";
import { ExportStudents } from "./export-students";

/** The class's list to take along, for whoever may take the school's records out. */
export async function ClassDownload({
  classId,
  className,
  schoolId,
}: {
  classId: string;
  className: string;
  schoolId: string;
}) {
  const { exports } = await getMyAreas({ isWide: true, schoolId });
  return exports === "change" && <ExportStudents classId={classId} className={className} />;
}
