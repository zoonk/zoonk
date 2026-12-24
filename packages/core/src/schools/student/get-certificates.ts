import "server-only";
import { type z } from "zod";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { seeCertificates } from "./own-certificates";

export type StudentCertificates = z.output<typeof seeCertificates.output>;

export async function getCertificates({
  personId,
}: {
  personId: string;
}): Promise<SchoolAnswer<StudentCertificates>> {
  "use cache: private";

  return askSchool(seeCertificates, { personId });
}
