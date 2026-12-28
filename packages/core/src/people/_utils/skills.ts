import { type Certificate } from "@zoonk/db";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import {
  courseCertificateDetailsSchema,
  languageLevelCertificateDetailsSchema,
} from "../../certificates/certificate-contract";
import { type RoleRow, sortRoles, toPictures, toProvedBrand } from "./experience";
import { type PageRows } from "./page-rows";

export type SkillRow = PageRows["profileSkills"][number];

const DAY_LENGTH = 10;

function toDay(date: Date): string {
  return date.toISOString().slice(0, DAY_LENGTH);
}

function countLessons({ details, kind }: Certificate): number {
  if (kind === "course") {
    const counted = courseCertificateDetailsSchema.safeParse(details).data;
    return counted ? counted.lessonsStudied + counted.lessonsTestedOut : 0;
  }

  return languageLevelCertificateDetailsSchema.safeParse(details).data?.lessonsStudied ?? 0;
}

/** What the level behind a skill covers, in the certificate's own words. */
export function getSkillTopics(certificate: Certificate | null): string[] {
  if (!certificate) {
    return [];
  }

  return certificate.kind === "course"
    ? (courseCertificateDetailsSchema.safeParse(certificate.details).data?.topics ?? [])
    : (languageLevelCertificateDetailsSchema.safeParse(certificate.details).data?.canDo ?? []);
}

function toLessons(certificate: Certificate) {
  const count = countLessons(certificate);

  return certificate.completedOn && count > 0
    ? { count, finishedOn: toDay(certificate.completedOn) }
    : null;
}

function toTest({
  certificate,
  tests,
}: {
  certificate: Certificate;
  tests: PageRows["skillTests"];
}) {
  const { key, kind, testedAt } = certificate;
  const sitting = tests.findLast((test) => test.key === key && test.kind === kind);
  return testedAt ? { questions: sitting?.asked ?? null, testedOn: toDay(testedAt) } : null;
}

/** One they typed has no certificate, and its name is their own words. */
export function toSkill({
  certificate,
  id,
  name,
  tests,
}: {
  certificate: Certificate | null;
  id: string;
  name: string | null;
  tests: PageRows["skillTests"];
}) {
  return {
    courseLevel: certificate?.courseLevel ?? null,
    id,
    lessons: certificate && toLessons(certificate),
    level: CEFR_LEVELS.find((level) => level === certificate?.level) ?? null,
    name: certificate ? certificate.title : name,
    targetLanguage: certificate?.targetLanguage ?? null,
    test: certificate && toTest({ certificate, tests }),
  };
}

/** The work a skill shows in, of the work the reader may see. */
export function findSkillWork({ page, skill }: { page: PageRows; skill: SkillRow }) {
  const projectIds = new Set(skill.uses.map(({ projectId }) => projectId));
  const roleIds = new Set(skill.uses.map(({ roleId }) => roleId));

  return {
    projects: page.projects.filter(({ id }) => projectIds.has(id)),
    roles: sortRoles(page.profileRoles.filter(({ id }) => roleIds.has(id))),
  };
}

function toBrands(roles: readonly RoleRow[]) {
  const brands = roles.flatMap((role) => toProvedBrand(role) ?? []);
  return [...new Map(brands.map((brand) => [brand.slug, brand])).values()];
}

export function toSkillWork({ projects, roles }: ReturnType<typeof findSkillWork>) {
  return { brands: toBrands(roles), pictures: toPictures(projects) };
}
