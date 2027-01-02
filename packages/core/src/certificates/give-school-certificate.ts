import "server-only";
import { foundRow, tables } from "@zoonk/db";
import { createRandomCode } from "../_utils/random-code";
import { type ReadsOf } from "../schools/access/in-schools";
import { CERTIFICATE_CODE_LENGTH, type CourseCertificateDetails } from "./certificate-contract";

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
  db: ReadsOf<"certificates">,
  { completedOn, course, details, holder, issuer, now }: SchoolCertificate,
): Promise<GivenCertificate> {
  const row = {
    code: createRandomCode(CERTIFICATE_CODE_LENGTH),
    completedOn,
    courseId: course.id,
    details: { ...details, audience: null, lessonsTestedOut: 0 } satisfies CourseCertificateDetails,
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

  await db.insert(tables.certificates).values(row).onConflictDoNothing();

  const given = await db.query.certificates
    .findFirst({
      columns: { code: true, completedOn: true, publicName: true },
      where: { holderId: holder.id, key: course.id, kind: "course" },
    })
    .then(foundRow);

  return { ...given, completedOn: given.completedOn ?? completedOn };
}
