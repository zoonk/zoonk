import { type Certificate, type Course, type User } from "@zoonk/db";
import { CEFR_LEVELS, type CefrLevel } from "@zoonk/utils/cefr";
import {
  type CertificateFacts,
  type OwnedCertificateFacts,
  courseCertificateDetailsSchema,
  languageLevelCertificateDetailsSchema,
} from "../certificate-contract";

const LOGICAL_DATE_LENGTH = 10;

export const CERTIFICATE_FACTS_INCLUDE = {
  with: {
    course: { columns: { audience: true, isPublished: true, visibility: true } },
    user: { columns: { isAnonymous: true, name: true } },
  },
} as const;

export type CertificateRow = Certificate & {
  course: Pick<Course, "audience" | "isPublished" | "visibility"> | null;
  user: Pick<User, "isAnonymous" | "name">;
};

const NO_DETAILS = {
  audience: null,
  canDo: [],
  category: null,
  lessonsStudied: null,
  lessonsTestedOut: null,
  minutes: null,
  topics: [],
} satisfies Partial<CertificateFacts>;

/** A guest has no profile to name. */
function getRecipientName(user: CertificateRow["user"]): string | null {
  return user.isAnonymous ? null : user.name.trim() || null;
}

function toCertifiedLevel(level: string | null): CefrLevel | null {
  return CEFR_LEVELS.find((band) => band === level) ?? null;
}

function getKindDetails(row: CertificateRow) {
  if (row.kind === "course") {
    const details = courseCertificateDetailsSchema.parse(row.details);
    // The release before this one wrote certificates without it while the migration ran.
    return { ...details, audience: details.audience ?? row.course?.audience ?? null };
  }

  return languageLevelCertificateDetailsSchema.parse(row.details);
}

export function toCertificateFacts(row: CertificateRow): CertificateFacts {
  if (!row.completedOn) {
    throw new Error("Certificate missing lesson completion");
  }

  const isPublicCourse = row.course?.isPublished && row.course.visibility === "public";

  return {
    ...NO_DETAILS,
    ...getKindDetails(row),
    code: row.code,
    completedOn: row.completedOn.toISOString().slice(0, LOGICAL_DATE_LENGTH),
    courseId: isPublicCourse ? row.courseId : null,
    courseLevel: row.courseLevel,
    kind: row.kind,
    language: row.language,
    level: toCertifiedLevel(row.level),
    recipientName: getRecipientName(row.user),
    targetLanguage: row.targetLanguage,
    testedAt: row.testedAt?.toISOString() ?? null,
    title: row.title,
  };
}

export function toOwnedCertificateFacts(row: CertificateRow): OwnedCertificateFacts {
  return {
    ...toCertificateFacts(row),
    locked: row.issuedAt === null,
    shownAt: row.shownAt?.toISOString() ?? null,
  };
}
