import {
  type ClosedSchool,
  deleteClosedSchool,
  sendCertificate,
  tendClosedSchool,
} from "@zoonk/core/schools/data/delete-closed-school";
import { forgetOwedChildren } from "@zoonk/core/schools/data/forget-child";
import { forgetOldRecords, listSchoolsToTend } from "@zoonk/core/schools/data/forget-old-records";

export async function listSchoolsToTendStep(): Promise<string[]> {
  "use step";

  return listSchoolsToTend();
}

/** Finds what's old by its own dates, so a step that runs twice finds nothing left to do. */
export async function forgetOldRecordsStep(schoolId: string): Promise<void> {
  "use step";

  await forgetOldRecords({ schoolId });
}

export async function forgetOwedChildrenStep(): Promise<void> {
  "use step";

  await forgetOwedChildren();
}

/** Null unless its last days are over and nothing holds it. */
export async function findDeletableSchoolStep(schoolId: string): Promise<ClosedSchool | null> {
  "use step";

  const tended = await tendClosedSchool({ schoolId });
  return tended.is === "deletable" ? tended.school : null;
}

export async function deleteSchoolStep(schoolId: string): Promise<"deleted" | "stays"> {
  "use step";

  return deleteClosedSchool(schoolId);
}

/** A step of its own, with what the one before found, since by now nothing else knows whom to tell. */
export async function sendCertificateStep(school: ClosedSchool): Promise<void> {
  "use step";

  await sendCertificate(school);
}
