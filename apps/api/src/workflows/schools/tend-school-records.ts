import { settle } from "../_shared/workflow-report";
import {
  deleteSchoolStep,
  findDeletableSchoolStep,
  forgetOldRecordsStep,
  forgetOwedChildrenStep,
  listSchoolsToTendStep,
  sendCertificateStep,
} from "./steps/school-record-steps";

/** One that's going goes whole. Any other loses only what's too old. */
async function tendSchoolRecords(schoolId: string): Promise<void> {
  const school = await findDeletableSchoolStep(schoolId);

  if (!school) {
    await forgetOldRecordsStep(schoolId);
    return;
  }

  if ((await deleteSchoolStep(schoolId)) === "deleted") {
    await sendCertificateStep(school);
  }
}

/** Once a night, every record whose time is over. One school that fails leaves the others to go on. */
export async function tendRecords(): Promise<void> {
  const schoolIds = await listSchoolsToTendStep();

  await settle("schoolRecords", [
    forgetOwedChildrenStep(),
    ...schoolIds.map((schoolId) => tendSchoolRecords(schoolId)),
  ]);
}
