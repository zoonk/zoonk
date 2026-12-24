import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { createCertificateCode } from "./_utils/certificate-code";
import { type CourseCertificateDetails } from "./certificate-contract";

type SchoolCertificate = {
  completedOn: Date;
  course: { id: string; language: string; title: string };
  /** `minutes` are the time really spent. */
  details: Pick<
    CourseCertificateDetails,
    "category" | "isStudents" | "lessonsStudied" | "minutes" | "topics"
  >;
  /** `publicName` is all anyone with the code reads of them: a grown-up's name, and a child's initials. */
  holder: { id: string; publicName: string };
  /** `name` is null until our team knows who answers for the school. */
  issuer: { id: string; name: string | null };
  now: Date;
};

export type GivenCertificate = { code: string; completedOn: Date; publicName: string | null };

/**
 * A certificate for a course somebody finished at school, given in the school's own transaction. Once for each
 * person and course: a second time finds the first one, with its code and its day.
 */
export async function giveSchoolCertificate(
  db: Pick<TransactionClient, "certificate">,
  { completedOn, course, details, holder, issuer, now }: SchoolCertificate,
): Promise<GivenCertificate> {
  const row = {
    code: createCertificateCode(),
    completedOn,
    courseId: course.id,
    details: { ...details, lessonsTestedOut: 0 } satisfies CourseCertificateDetails,
    holderId: holder.id,
    issuedAt: now,
    issuerId: issuer.id,
    issuerName: issuer.name,
    key: course.id,
    kind: "course" as const,
    language: course.language,
    publicName: holder.publicName,
    title: course.title,
  };

  await db.certificate.createMany({ data: row, skipDuplicates: true });

  return db.certificate.findUniqueOrThrow({
    select: { code: true, completedOn: true, publicName: true },
    where: { holderCertificate: { holderId: holder.id, key: course.id, kind: "course" } },
  });
}
